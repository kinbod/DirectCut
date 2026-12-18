// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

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
#include <fstream>
#include <iomanip>
#include <mutex>
#include <numeric>
#include <sstream>
#include <thread>
#include <unordered_map>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <spawn.h>
#include <sys/wait.h>
extern char** environ;
#endif

extern "C" {
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/channel_layout.h>
#include <libavutil/opt.h>
#include <libswresample/swresample.h>
}

namespace directcut {

namespace {

constexpr double kMasterRate = 48000.0;
constexpr double kPiD = 3.14159265358979323846;

struct BiquadD {
    double b0 = 1.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0;
    double z1 = 0.0, z2 = 0.0;

    double run(double x) {
        const double y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b2 * x - a2 * y;
        return y;
    }

    static BiquadD highpass(double freq_hz, double q, double sr = kMasterRate) {
        const double w = 2.0 * kPiD * freq_hz / sr;
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        const double alpha = sw / (2.0 * q);
        const double a0 = 1.0 + alpha;
        BiquadD f;
        f.b0 = ((1.0 + cw) * 0.5) / a0;
        f.b1 = -(1.0 + cw) / a0;
        f.b2 = f.b0;
        f.a1 = (-2.0 * cw) / a0;
        f.a2 = (1.0 - alpha) / a0;
        return f;
    }

    static BiquadD lowpass(double freq_hz, double q, double sr = kMasterRate) {
        const double w = 2.0 * kPiD * freq_hz / sr;
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        const double alpha = sw / (2.0 * q);
        const double a0 = 1.0 + alpha;
        BiquadD f;
        f.b0 = ((1.0 - cw) * 0.5) / a0;
        f.b1 = (1.0 - cw) / a0;
        f.b2 = f.b0;
        f.a1 = (-2.0 * cw) / a0;
        f.a2 = (1.0 - alpha) / a0;
        return f;
    }

    static BiquadD lowshelf(double freq_hz, double slope, double gain_db, double sr = kMasterRate) {
        const double A = std::pow(10.0, gain_db / 40.0);
        const double w = 2.0 * kPiD * freq_hz / sr;
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        const double alpha = sw * 0.5 * std::sqrt(std::max(1e-6, (A + 1.0 / A) * (1.0 / slope - 1.0) + 2.0));
        const double two_sqrt_a_alpha = 2.0 * std::sqrt(A) * alpha;
        const double a0 = (A + 1.0) + (A - 1.0) * cw + two_sqrt_a_alpha;
        BiquadD f;
        f.b0 = (A * ((A + 1.0) - (A - 1.0) * cw + two_sqrt_a_alpha)) / a0;
        f.b1 = (2.0 * A * ((A - 1.0) - (A + 1.0) * cw)) / a0;
        f.b2 = (A * ((A + 1.0) - (A - 1.0) * cw - two_sqrt_a_alpha)) / a0;
        f.a1 = (-2.0 * ((A - 1.0) + (A + 1.0) * cw)) / a0;
        f.a2 = ((A + 1.0) + (A - 1.0) * cw - two_sqrt_a_alpha) / a0;
        return f;
    }

    static BiquadD peaking(double freq_hz, double bw_oct, double gain_db, double sr = kMasterRate) {
        const double A = std::pow(10.0, gain_db / 40.0);
        const double w = 2.0 * kPiD * freq_hz / sr;
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        const double q = 1.0 / (2.0 * std::sinh(std::log(2.0) * 0.5 * bw_oct * (w / std::max(1e-6, sw))));
        const double alpha = sw / (2.0 * std::max(0.1, q));
        const double a0 = 1.0 + alpha / A;
        BiquadD f;
        f.b0 = (1.0 + alpha * A) / a0;
        f.b1 = (-2.0 * cw) / a0;
        f.b2 = (1.0 - alpha * A) / a0;
        f.a1 = (-2.0 * cw) / a0;
        f.a2 = (1.0 - alpha / A) / a0;
        return f;
    }

    static BiquadD highshelf(double freq_hz, double slope, double gain_db, double sr = kMasterRate) {
        const double A = std::pow(10.0, gain_db / 40.0);
        const double w = 2.0 * kPiD * freq_hz / sr;
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        const double alpha = sw * 0.5 * std::sqrt(std::max(1e-6, (A + 1.0 / A) * (1.0 / slope - 1.0) + 2.0));
        const double two_sqrt_a_alpha = 2.0 * std::sqrt(A) * alpha;
        const double a0 = (A + 1.0) - (A - 1.0) * cw + two_sqrt_a_alpha;
        BiquadD f;
        f.b0 = (A * ((A + 1.0) + (A - 1.0) * cw + two_sqrt_a_alpha)) / a0;
        f.b1 = (-2.0 * A * ((A - 1.0) + (A + 1.0) * cw)) / a0;
        f.b2 = (A * ((A + 1.0) + (A - 1.0) * cw - two_sqrt_a_alpha)) / a0;
        f.a1 = (2.0 * ((A - 1.0) - (A + 1.0) * cw)) / a0;
        f.a2 = ((A + 1.0) - (A - 1.0) * cw - two_sqrt_a_alpha) / a0;
        return f;
    }
};

const std::array<std::array<float, TruePeakDetector::kTaps>, 3>& true_peak_phases() {
    static const auto table = [] {
        std::array<std::array<float, TruePeakDetector::kTaps>, 3> out{};
        constexpr double ps[3] = {0.25, 0.50, 0.75};
        constexpr int half = static_cast<int>(TruePeakDetector::kHalf);
        for (size_t pi = 0; pi < 3; ++pi) {
            double coeffs[TruePeakDetector::kTaps]{};
            double sum = 0.0;
            for (int idx = 0; idx < static_cast<int>(TruePeakDetector::kTaps); ++idx) {
                const int j = -(half - 1) + idx;
                const double x = ps[pi] - static_cast<double>(j);
                const double sinc = (std::abs(x) < 1e-12) ? 1.0 : std::sin(kPiD * x) / (kPiD * x);
                const double w = 0.5 + 0.5 * std::cos(kPiD * x / (static_cast<double>(half) + 0.5));
                coeffs[idx] = sinc * w;
                sum += coeffs[idx];
            }
            for (size_t idx = 0; idx < TruePeakDetector::kTaps; ++idx) {
                out[pi][idx] = static_cast<float>(coeffs[idx] / sum);
            }
        }
        return out;
    }();
    return table;
}

double power_to_lufs(double power) {
    return -0.691 + 10.0 * std::log10(std::max(power, 1e-12));
}

double linear_to_db(double v) {
    return v > 1e-12 ? 20.0 * std::log10(v) : -120.0;
}

// Cached radix-2 FFT plan with precomputed bit-reversal permutation and twiddle factors.
struct FftPlan {
    size_t n = 0;
    std::vector<size_t> bitrev;
    std::vector<std::vector<std::complex<double>>> fwd_twiddles;
    std::vector<std::vector<std::complex<double>>> inv_twiddles;

    explicit FftPlan(size_t size) : n(size), bitrev(size, 0) {
        for (size_t i = 1, j = 0; i < n; ++i) {
            size_t bit = n >> 1;
            for (; j & bit; bit >>= 1) j ^= bit;
            j ^= bit;
            bitrev[i] = j;
        }
        for (size_t len = 2; len <= n; len <<= 1) {
            const size_t half = len >> 1;
            std::vector<std::complex<double>> ft(half), it(half);
            const double step = 2.0 * kPiD / static_cast<double>(len);
            for (size_t j = 0; j < half; ++j) {
                const double a = step * static_cast<double>(j);
                const double c = std::cos(a);
                const double s = std::sin(a);
                ft[j] = std::complex<double>(c, -s);
                it[j] = std::complex<double>(c, s);
            }
            fwd_twiddles.push_back(std::move(ft));
            inv_twiddles.push_back(std::move(it));
        }
    }
};

const FftPlan& get_fft_plan(size_t n) {
    static const FftPlan plan_1024(1024);
    static const FftPlan plan_4096(4096);
    if (n == 1024) return plan_1024;
    if (n == 4096) return plan_4096;
    thread_local std::unordered_map<size_t, FftPlan> extra;
    auto it = extra.find(n);
    if (it == extra.end()) {
        it = extra.emplace(n, FftPlan(n)).first;
    }
    return it->second;
}

// Self-contained radix-2 FFT / IFFT with cached twiddle factors (zero per-frame trig calls).
void fft_radix2(std::vector<std::complex<double>>& a, bool inverse) {
    const size_t n = a.size();
    const FftPlan& plan = get_fft_plan(n);
    for (size_t i = 0; i < n; ++i) {
        const size_t j = plan.bitrev[i];
        if (i < j) std::swap(a[i], a[j]);
    }
    const auto& tw_stages = inverse ? plan.inv_twiddles : plan.fwd_twiddles;
    size_t stage = 0;
    for (size_t len = 2; len <= n; len <<= 1, ++stage) {
        const size_t half = len >> 1;
        const auto& tw = tw_stages[stage];
        for (size_t i = 0; i < n; i += len) {
            for (size_t j = 0; j < half; ++j) {
                const auto u = a[i + j];
                const auto v = a[i + j + half] * tw[j];
                a[i + j] = u + v;
                a[i + j + half] = u - v;
            }
        }
    }
    if (inverse) {
        const double inv_n = 1.0 / static_cast<double>(n);
        for (auto& x : a) x *= inv_n;
    }
}

void scale_and_limit_inplace(std::vector<float>& pcm, double gain_db, double ceiling_dbtp = -1.0) {
    const float g = static_cast<float>(std::pow(10.0, gain_db / 20.0));
    if (std::abs(gain_db) > 1e-6) {
        for (float& s : pcm) s *= g;
    }
    apply_true_peak_limiter_inplace(pcm, ceiling_dbtp);
}

// Measures sample lag of `voice` relative to `original` using 2nd-difference cross-correlation.
int estimate_offset_frames(const std::vector<float>& original, const std::vector<float>& voice) {
    const size_t total = std::min(original.size(), voice.size()) / 2;
    const size_t reach = static_cast<size_t>(kMasterRate * 0.05); // +/- 50ms search
    const size_t span = std::min(total, static_cast<size_t>(kMasterRate * 4.0));
    if (span <= reach * 4 || total <= reach * 2 + 16) return 0;

    const size_t start = std::max(reach, total / 2 - span / 2);
    const size_t avail_span = std::min(span, total - start - reach);
    if (avail_span < 1024) return 0;

    auto extract_detail = [](const std::vector<float>& src, size_t from, size_t count) {
        std::vector<float> d(count, 0.0f);
        for (size_t i = 0; i < count; ++i) {
            d[i] = 0.5f * (src[(from + i) * 2] + src[(from + i) * 2 + 1]);
        }
        for (int pass = 0; pass < 2; ++pass) {
            for (size_t i = count - 1; i > 0; --i) d[i] -= d[i - 1];
            d[0] = 0.0f;
        }
        return d;
    };

    const auto orig = extract_detail(original, start, avail_span);
    const auto cand = extract_detail(voice, start - reach, avail_span + 2 * reach);

    // Coarse-to-fine search for speed (step 8 then refine +/- 16 around best).
    double best_score = 0.0;
    int best_lag = 0;
    const int max_lag = static_cast<int>(reach);
    for (int lag = -max_lag; lag <= max_lag; lag += 8) {
        const size_t base = static_cast<size_t>(lag + max_lag);
        double acc = 0.0;
        for (size_t i = 0; i < avail_span; i += 2) {
            acc += static_cast<double>(orig[i]) * static_cast<double>(cand[base + i]);
        }
        if (acc > best_score) {
            best_score = acc;
            best_lag = lag;
        }
    }
    const int lo = std::max(-max_lag, best_lag - 16);
    const int hi = std::min(max_lag, best_lag + 16);
    for (int lag = lo; lag <= hi; ++lag) {
        const size_t base = static_cast<size_t>(lag + max_lag);
        double acc = 0.0;
        for (size_t i = 0; i < avail_span; ++i) {
            acc += static_cast<double>(orig[i]) * static_cast<double>(cand[base + i]);
        }
        if (acc > best_score) {
            best_score = acc;
            best_lag = lag;
        }
    }
    return best_score > 1e-6 ? best_lag : 0;
}

std::vector<float> shift_stereo_frames(const std::vector<float>& input, int frames_earlier) {
    if (frames_earlier == 0 || input.empty()) return input;
    const size_t total = input.size() / 2;
    std::vector<float> out(input.size(), 0.0f);
    for (size_t i = 0; i < total; ++i) {
        const int64_t src = static_cast<int64_t>(i) + static_cast<int64_t>(frames_earlier);
        if (src >= 0 && src < static_cast<int64_t>(total)) {
            out[i * 2] = input[static_cast<size_t>(src) * 2];
            out[i * 2 + 1] = input[static_cast<size_t>(src) * 2 + 1];
        }
    }
    return out;
}

// Native cross-platform STFT Wiener spectral-subtraction voice separator.
// Preserves speech formants (110Hz..5.5kHz) with adaptive minimum-statistics noise floor tracking.
std::vector<float> native_spectral_voice_isolation(const std::vector<float>& input) {
    const size_t total_frames = input.size() / 2;
    if (total_frames < 64) return input;

    constexpr size_t kN = 1024;
    constexpr size_t kHop = 256;
    constexpr size_t kBins = kN / 2 + 1;

    std::vector<double> win(kN, 0.0);
    for (size_t i = 0; i < kN; ++i) {
        win[i] = 0.5 - 0.5 * std::cos(2.0 * kPiD * static_cast<double>(i) / static_cast<double>(kN));
    }

    // Pass 1: Collect frame-by-frame power spectra to estimate stationary noise floor per bin (15th percentile).
    const size_t num_frames = (total_frames + kHop - 1) / kHop;
    std::vector<std::vector<float>> bin_mags(kBins);
    for (size_t b = 0; b < kBins; ++b) bin_mags[b].reserve(num_frames);

    std::vector<std::complex<double>> spec(kN);
    for (size_t f = 0; f < num_frames; ++f) {
        const size_t pos = f * kHop;
        for (size_t i = 0; i < kN; ++i) {
            const size_t idx = pos + i;
            const double m = (idx < total_frames)
                ? 0.5 * (static_cast<double>(input[idx * 2]) + static_cast<double>(input[idx * 2 + 1]))
                : 0.0;
            spec[i] = std::complex<double>(m * win[i], 0.0);
        }
        fft_radix2(spec, false);
        for (size_t b = 0; b < kBins; ++b) {
            const double p = spec[b].real() * spec[b].real() + spec[b].imag() * spec[b].imag();
            bin_mags[b].push_back(static_cast<float>(p));
        }
    }

    // Estimate stationary noise floor per bin from quietest 15% of frames (robust against continuous speech).
    std::vector<double> noise_floor(kBins, 1e-12);
    for (size_t b = 0; b < kBins; ++b) {
        auto& v = bin_mags[b];
        if (v.empty()) continue;
        const size_t pct_idx = std::min(v.size() - 1, std::max<size_t>(0, v.size() * 15 / 100));
        std::nth_element(v.begin(), v.begin() + pct_idx, v.end());
        noise_floor[b] = std::max(1e-12, static_cast<double>(v[pct_idx]) * 1.45);
    }

    // Pass 2: Ephraim-Malah MMSE-LSA (Decision-Directed a-priori SNR) + speech-band harmonic gain mask (COLA overlap-add).
    auto expint_e1 = [](double v) -> double {
        // Accurate piecewise approximation of exponential integral E1(v) for v > 0 (Abramowitz & Stegun).
        if (v <= 1e-6) return 13.2;
        if (v < 1.0) {
            return -std::log(v) - 0.5772156649 + v * (0.99999193 - v * (0.24991055 - v * (0.05519968 - v * (0.00976004 - v * 0.00107857))));
        }
        const double num = v * (v * (v * (v + 8.5733287401) + 18.0590169730) + 8.6347608925) + 0.2677737343;
        const double den = v * (v * (v * (v + 9.5733223454) + 25.6329561486) + 21.0996530827) + 3.9584969228;
        return (std::exp(-v) / v) * (num / den);
    };

    std::vector<double> out_l(total_frames + kN, 0.0);
    std::vector<double> out_r(total_frames + kN, 0.0);
    std::vector<double> norm(total_frames + kN, 0.0);

    std::vector<double> prev_gain(kBins, 0.25);
    std::vector<double> prev_gamma(kBins, 1.0);
    // Pack stereo real channels (L + i*R) into a single complex FFT so 1 forward + 1 inverse FFT processes both channels.
    std::vector<std::complex<double>> spec_lr(kN);
    const double hz_per_bin = kMasterRate / static_cast<double>(kN);

    for (size_t f = 0; f < num_frames; ++f) {
        const size_t pos = f * kHop;
        for (size_t i = 0; i < kN; ++i) {
            const size_t idx = pos + i;
            const double lv = (idx < total_frames) ? static_cast<double>(input[idx * 2]) : 0.0;
            const double rv = (idx < total_frames) ? static_cast<double>(input[idx * 2 + 1]) : 0.0;
            const double w = win[i];
            spec_lr[i] = std::complex<double>(lv * w, rv * w);
        }
        fft_radix2(spec_lr, false);

        for (size_t b = 0; b < kBins; ++b) {
            const double freq = static_cast<double>(b) * hz_per_bin;
            const auto zb = spec_lr[b];
            const auto zm = (b == 0 || b == kN / 2) ? zb : spec_lr[kN - b];
            // |L[b]|^2 + |R[b]|^2 = 0.5 * (|Z[b]|^2 + |Z[N-b]|^2) for complex-packed real stereo.
            const double pz_b = zb.real() * zb.real() + zb.imag() * zb.imag();
            const double pz_m = zm.real() * zm.real() + zm.imag() * zm.imag();
            const double p_mid = 0.25 * (pz_b + pz_m);

            // Speech band prior: strong attenuation of sub-90Hz rumble & >8.5kHz hiss (air recovered in Stage 6).
            double band_prior = 1.0;
            if (freq < 90.0) {
                band_prior = std::clamp((freq / 90.0) * 0.22, 0.02, 0.22);
            } else if (freq > 8500.0) {
                band_prior = std::clamp(1.0 - (freq - 8500.0) / 4800.0, 0.04, 1.0);
            }

            // Decision-Directed a-priori SNR + Ephraim-Malah MMSE-LSA gain (suppresses musical noise cleanly).
            const double gamma = std::clamp(p_mid / std::max(1e-12, noise_floor[b]), 1e-4, 1000.0);
            constexpr double kAlpha = 0.96;
            const double xi = std::max(
                0.005,
                kAlpha * (prev_gain[b] * prev_gain[b] * prev_gamma[b]) + (1.0 - kAlpha) * std::max(gamma - 1.0, 0.0)
            );
            const double v = std::clamp((xi / (1.0 + xi)) * gamma, 1e-5, 25.0);
            const double lsa_g = (xi / (1.0 + xi)) * std::exp(0.5 * expint_e1(v));
            const double g = std::clamp(lsa_g * band_prior, 0.025, 1.0);
            prev_gain[b] = g;
            prev_gamma[b] = gamma;

            // Real even gain g[b] == g[N-b] scales L[b] and R[b] identically in packed Z[b] = L[b] + i*R[b].
            spec_lr[b] *= g;
            if (b > 0 && b < kN / 2) {
                spec_lr[kN - b] *= g;
            }
        }

        fft_radix2(spec_lr, true);

        for (size_t i = 0; i < kN; ++i) {
            const double w = win[i];
            out_l[pos + i] += spec_lr[i].real() * w;
            out_r[pos + i] += spec_lr[i].imag() * w;
            norm[pos + i] += w * w;
        }
    }

    std::vector<float> out(input.size(), 0.0f);
    for (size_t i = 0; i < total_frames; ++i) {
        const double inv = (norm[i] > 1e-6) ? (1.0 / norm[i]) : 1.0;
        out[i * 2] = static_cast<float>(out_l[i] * inv);
        out[i * 2 + 1] = static_cast<float>(out_r[i] * inv);
    }
    return out;
}

// Compute 7-octave vocal spectral balance relative to 1kHz (matches AudioEnhancer.swift `bandCentres`).
std::array<double, 7> analyze_voice_7bands(const std::vector<float>& voice) {
    static constexpr double kCentres[7] = {125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0};
    constexpr size_t kN = 4096;
    const size_t total = voice.size() / 2;
    std::array<double, 7> energy{};
    if (total < kN) return energy;

    std::vector<double> win(kN);
    for (size_t i = 0; i < kN; ++i) win[i] = 0.5 - 0.5 * std::cos(2.0 * kPiD * static_cast<double>(i) / static_cast<double>(kN));

    std::vector<std::complex<double>> spec(kN);
    const double hz = kMasterRate / static_cast<double>(kN);
    for (size_t pos = 0; pos + kN <= total; pos += kN) {
        double pwr = 0.0;
        for (size_t i = 0; i < kN; ++i) {
            const double m = 0.5 * (static_cast<double>(voice[(pos + i) * 2]) + static_cast<double>(voice[(pos + i) * 2 + 1]));
            pwr += m * m;
            spec[i] = std::complex<double>(m * win[i], 0.0);
        }
        if (pwr / static_cast<double>(kN) <= 1e-5) continue;
        fft_radix2(spec, false);
        for (size_t k = 0; k < 7; ++k) {
            const size_t lo = std::max<size_t>(1, static_cast<size_t>(kCentres[k] / 1.414 / hz));
            const size_t hi = std::min<size_t>(kN / 2 - 1, static_cast<size_t>(kCentres[k] * 1.414 / hz));
            double e = 0.0;
            for (size_t b = lo; b <= hi; ++b) {
                e += spec[b].real() * spec[b].real() + spec[b].imag() * spec[b].imag();
            }
            energy[k] += e;
        }
    }

    const double ref = energy[3] > 0.0 ? energy[3] : 1.0;
    std::array<double, 7> rel{};
    for (size_t k = 0; k < 7; ++k) {
        rel[k] = energy[k] > 0.0 ? 10.0 * std::log10(energy[k] / ref) : 0.0;
    }
    return rel;
}

// 6-band studio vocal EQ + gentle dynamics (matches AudioEnhancer.swift `equalizer` & `dynamics`).
void apply_studio_vocal_polish_inplace(std::vector<float>& pcm, const std::array<double, 7>& voice_bands, double voice_lufs) {
    static constexpr double kStudioVoice[7] = {-1.0, 3.0, 3.0, 0.0, -3.0, -5.0, -11.0};
    // Average brightness excess across 2kHz, 4kHz, 8kHz (indices 4, 5, 6).
    double bright_sum = 0.0;
    for (size_t k = 4; k < 7; ++k) bright_sum += (voice_bands[k] - kStudioVoice[k]);
    const double ease_db = std::clamp((bright_sum / 3.0) * 0.25, 0.0, 3.0);

    std::vector<BiquadD> eq_l = {
        BiquadD::highpass(100.0, 0.7071),
        BiquadD::peaking(500.0, 1.0, 2.5),
        BiquadD::peaking(1400.0, 1.2, 5.5),
        BiquadD::peaking(3200.0, 1.0, 4.0),
        BiquadD::highshelf(7000.0, 0.9, 4.0)
    };
    if (ease_db >= 0.1) {
        eq_l.push_back(BiquadD::highshelf(4000.0, 0.9, -ease_db));
    }
    std::vector<BiquadD> eq_r = eq_l;

    // Dynamics processor parameters matching AudioEnhancer.swift:
    // Compressor above (lufs + 6 dB), soft ratio ~2.5:1; downward expander below (lufs - 24 dB), ratio 2:1.
    const double comp_thresh = std::clamp(voice_lufs + 6.0, -40.0, 0.0);
    const double exp_thresh = std::clamp(voice_lufs - 24.0, -80.0, -15.0);
    const double atk = std::exp(-1.0 / (0.004 * kMasterRate));
    const double rel = std::exp(-1.0 / (0.120 * kMasterRate));
    double env = 1e-6;

    const size_t total = pcm.size() / 2;
    for (size_t i = 0; i < total; ++i) {
        double l = static_cast<double>(pcm[i * 2]);
        double r = static_cast<double>(pcm[i * 2 + 1]);
        for (size_t b = 0; b < eq_l.size(); ++b) {
            l = eq_l[b].run(l);
            r = eq_r[b].run(r);
        }
        const double det = std::max(std::abs(l), std::abs(r));
        env = (det > env) ? (det + (env - det) * atk) : (det + (env - det) * rel);
        const double env_db = 20.0 * std::log10(env + 1e-9);

        double gain_db = 0.0;
        if (env_db > comp_thresh) {
            // Soft compression (2.5:1)
            gain_db = -(env_db - comp_thresh) * 0.6;
        } else if (env_db < exp_thresh) {
            // Gentle downward expansion (2:1, clamped at -18 dB to avoid choppy gating)
            gain_db = std::max(-18.0, (env_db - exp_thresh) * 0.5);
        }
        const double g = std::pow(10.0, gain_db / 20.0);
        pcm[i * 2] = static_cast<float>(l * g);
        pcm[i * 2 + 1] = static_cast<float>(r * g);
    }
}

// High-frequency (>10.5kHz) breath/air recovery gated by pause hiss floor (matches AudioEnhancer.swift `addAir`).
void add_gated_air_inplace(
    std::vector<float>& polished,
    const std::vector<float>& original,
    const std::vector<float>& isolated,
    double voice_lufs
) {
    const size_t total = std::min({polished.size(), original.size(), isolated.size()}) / 2;
    if (total < 4800) return;

    // 1. Measure pause hiss floor above 10.5kHz over quietest 15% of 50ms voice windows.
    BiquadD hp1 = BiquadD::highpass(10500.0, 0.7071);
    BiquadD hp2 = BiquadD::highpass(10500.0, 0.7071);
    const size_t win = static_cast<size_t>(kMasterRate * 0.05);
    std::vector<std::pair<double, double>> stretches;
    stretches.reserve(total / win + 1);
    double v_pwr = 0.0, a_pwr = 0.0;
    size_t filled = 0;
    for (size_t i = 0; i < total; ++i) {
        const double xm = 0.5 * (static_cast<double>(original[i * 2]) + static_cast<double>(original[i * 2 + 1]));
        const double y = hp2.run(hp1.run(xm));
        const double sm = 0.5 * (static_cast<double>(isolated[i * 2]) + static_cast<double>(isolated[i * 2 + 1]));
        v_pwr += sm * sm;
        a_pwr += y * y;
        if (++filled == win) {
            stretches.emplace_back(v_pwr / static_cast<double>(win), a_pwr / static_cast<double>(win));
            v_pwr = 0.0;
            a_pwr = 0.0;
            filled = 0;
        }
    }
    double hiss = 1e-12;
    if (!stretches.empty()) {
        std::sort(stretches.begin(), stretches.end(), [](const auto& a, const auto& b) { return a.first < b.first; });
        const size_t k = std::max<size_t>(1, stretches.size() * 15 / 100);
        double sum = 0.0;
        for (size_t i = 0; i < k; ++i) sum += stretches[i].second;
        hiss = std::max(1e-14, sum / static_cast<double>(k));
    }

    // 2. Add back gated air per channel when voice is active and air exceeds hiss floor.
    BiquadD hpl1 = BiquadD::highpass(10500.0, 0.7071);
    BiquadD hpl2 = BiquadD::highpass(10500.0, 0.7071);
    BiquadD hpr1 = BiquadD::highpass(10500.0, 0.7071);
    BiquadD hpr2 = BiquadD::highpass(10500.0, 0.7071);
    const double atk = std::exp(-1.0 / (0.005 * kMasterRate));
    const double rel = std::exp(-1.0 / (0.080 * kMasterRate));
    const double smooth = std::exp(-1.0 / (0.050 * kMasterRate));
    const double floor_db = voice_lufs - 25.0;

    double follow = 0.0;
    double air_pwr = 0.0;
    for (size_t i = 0; i < total; ++i) {
        const double speak = std::max(std::abs(static_cast<double>(isolated[i * 2])),
                                      std::abs(static_cast<double>(isolated[i * 2 + 1])));
        follow = (speak > follow) ? (speak + (follow - speak) * atk) : (speak + (follow - speak) * rel);
        const double db = 20.0 * std::log10(follow + 1e-9);
        const double gate = std::clamp((db - floor_db) / 10.0, 0.0, 1.0);

        const double air_l = hpl2.run(hpl1.run(static_cast<double>(original[i * 2])));
        const double air_r = hpr2.run(hpr1.run(static_cast<double>(original[i * 2 + 1])));
        const double inst_pwr = 0.5 * (air_l * air_l + air_r * air_r);
        air_pwr = inst_pwr + (air_pwr - inst_pwr) * smooth;

        const double clean = std::clamp((air_pwr / hiss - 1.0) / 3.0, 0.0, 1.0);
        const float open = static_cast<float>(gate * clean);
        polished[i * 2] += static_cast<float>(air_l) * open;
        polished[i * 2 + 1] += static_cast<float>(air_r) * open;
    }
}

} // namespace

// ============================================================================
// TruePeakDetector
// ============================================================================

TruePeakDetector::TruePeakDetector() {
    reset();
}

void TruePeakDetector::reset() {
    for (size_t i = 0; i < kTaps; ++i) {
        left_[i] = 0.0f;
        right_[i] = 0.0f;
    }
    head_ = 0;
}

float TruePeakDetector::push(float l, float r) {
    static_assert((kTaps & (kTaps - 1)) == 0, "kTaps must be a power of two");
    constexpr size_t kMask = kTaps - 1;
    left_[head_] = l;
    right_[head_] = r;
    head_ = (head_ + 1) & kMask;

    const size_t at = (head_ + kHalf - 1) & kMask;
    float peak = std::max(std::abs(left_[at]), std::abs(right_[at]));

    const auto& phases = true_peak_phases();
    for (size_t p = 0; p < 3; ++p) {
        const auto& ph = phases[p];
        float a = 0.0f, b = 0.0f;
        for (size_t j = 0; j < kTaps; ++j) {
            const size_t k = (head_ + j) & kMask;
            a += ph[j] * left_[k];
            b += ph[j] * right_[k];
        }
        peak = std::max({peak, std::abs(a), std::abs(b)});
    }
    return peak;
}

// ============================================================================
// PeakLimiter
// ============================================================================

PeakLimiter::PeakLimiter(double ceiling_db) {
    ceiling_ = static_cast<float>(std::pow(10.0, ceiling_db / 20.0));
    release_ = std::exp(-1.0 / (0.08 * kMasterRate));
    const size_t total = TruePeakDetector::kHalf + kAhead;
    delay_l_.assign(total, 0.0f);
    delay_r_.assign(total, 0.0f);
    held_.assign(kAhead, 1.0);
    held_sum_ = static_cast<double>(kAhead);
}

void PeakLimiter::step(float l, float r, float& out_l, float& out_r) {
    const float peak = detector_.push(l, r);
    const float allowed = (peak > ceiling_ && peak > 1e-9f) ? (ceiling_ / peak) : 1.0f;

    while (win_head_ != win_tail_) {
        const size_t back_idx = (win_tail_ - 1) & kWindowRingMask;
        if (window_ring_[back_idx].second >= allowed) {
            win_tail_ = back_idx;
        } else {
            break;
        }
    }
    window_ring_[win_tail_] = {frame_index_, allowed};
    win_tail_ = (win_tail_ + 1) & kWindowRingMask;
    const int64_t expire = frame_index_ - static_cast<int64_t>(kAhead + 1);
    while (win_head_ != win_tail_ && window_ring_[win_head_].first <= expire) {
        win_head_ = (win_head_ + 1) & kWindowRingMask;
    }
    ++frame_index_;

    const double low = (win_head_ == win_tail_) ? 1.0 : static_cast<double>(window_ring_[win_head_].second);
    held_sum_ += low - held_[held_head_];
    held_[held_head_] = low;
    if (++held_head_ == held_.size()) held_head_ = 0;
    const double target = std::min(1.0, std::max(0.0, held_sum_ / static_cast<double>(held_.size())));

    gain_ = (target < gain_) ? target : (target - (target - gain_) * release_);

    const float dl = delay_l_[delay_head_];
    const float dr = delay_r_[delay_head_];
    delay_l_[delay_head_] = l;
    delay_r_[delay_head_] = r;
    if (++delay_head_ == delay_l_.size()) delay_head_ = 0;

    const float g = static_cast<float>(gain_);
    out_l = std::clamp(dl * g, -ceiling_, ceiling_);
    out_r = std::clamp(dr * g, -ceiling_, ceiling_);
}

void PeakLimiter::process_inplace(float* interleaved_stereo, size_t frame_count) {
    for (size_t i = 0; i < frame_count; ++i) {
        float ol = 0.0f, or_ = 0.0f;
        step(interleaved_stereo[i * 2], interleaved_stereo[i * 2 + 1], ol, or_);
        interleaved_stereo[i * 2] = ol;
        interleaved_stereo[i * 2 + 1] = or_;
    }
}

std::vector<float> PeakLimiter::flush() {
    std::vector<float> tail(latency() * 2, 0.0f);
    process_inplace(tail.data(), latency());
    return tail;
}

void apply_true_peak_limiter_inplace(std::vector<float>& interleaved_48k_stereo, double ceiling_dbtp) {
    const size_t total_frames = interleaved_48k_stereo.size() / 2;
    if (total_frames == 0) return;

    // Truly in-place latency-compensated limiting (0 full-track copies; saves 100% of temporary track buffer).
    PeakLimiter limiter(ceiling_dbtp);
    const size_t lat = limiter.latency();
    size_t write_idx = 0;
    float* data = interleaved_48k_stereo.data();

    // Process all input frames; once `i >= lat`, output corresponds to `i - lat` which has already been read.
    for (size_t i = 0; i < total_frames; ++i) {
        float sample_pair[2] = {data[i * 2], data[i * 2 + 1]};
        limiter.process_inplace(sample_pair, 1);
        if (i >= lat) {
            data[write_idx * 2] = sample_pair[0];
            data[write_idx * 2 + 1] = sample_pair[1];
            ++write_idx;
        }
    }
    // Drain remaining latency tail frames directly into the remaining output slots.
    const size_t tail_skip = (lat > total_frames) ? (lat - total_frames) : 0;
    for (size_t i = 0; i < lat; ++i) {
        float zero_pair[2] = {0.0f, 0.0f};
        limiter.process_inplace(zero_pair, 1);
        if (i >= tail_skip && write_idx < total_frames) {
            data[write_idx * 2] = zero_pair[0];
            data[write_idx * 2 + 1] = zero_pair[1];
            ++write_idx;
        }
    }
}

// ============================================================================
// ITU-R BS.1770-4 K-weighted Integrated Loudness Meter
// ============================================================================

LoudnessResult measure_loudness_bs1770(const float* interleaved_48k_stereo, size_t frame_count) {
    LoudnessResult res;
    if (!interleaved_48k_stereo || frame_count == 0) return res;

    // Exact 48 kHz K-weighting stages (ITU-R BS.1770-4 / Editroom Loudness.swift).
    auto make_k_filters = []() -> std::array<BiquadD, 2> {
        BiquadD shelf;
        shelf.b0 = 1.53512485958697;
        shelf.b1 = -2.69169618940638;
        shelf.b2 = 1.19839281085285;
        shelf.a1 = -1.69065929318241;
        shelf.a2 = 0.73248077421585;

        BiquadD hp;
        hp.b0 = 1.0;
        hp.b1 = -2.0;
        hp.b2 = 1.0;
        hp.a1 = -1.99004745483398;
        hp.a2 = 0.99007225036621;
        return {shelf, hp};
    };

    auto left = make_k_filters();
    auto right = make_k_filters();
    TruePeakDetector detector;

    constexpr size_t kStep = 4800; // 100ms @ 48kHz; 4 steps = 400ms block with 75% overlap
    std::vector<double> steps;
    steps.reserve(frame_count / kStep + 2);

    double acc = 0.0;
    size_t count = 0;
    float sample_peak = 0.0f;
    float true_peak = 0.0f;

    for (size_t i = 0; i < frame_count; ++i) {
        const float l = interleaved_48k_stereo[i * 2];
        const float r = interleaved_48k_stereo[i * 2 + 1];
        sample_peak = std::max({sample_peak, std::abs(l), std::abs(r)});
        true_peak = std::max(true_peak, detector.push(l, r));

        const double x = left[1].run(left[0].run(static_cast<double>(l)));
        const double y = right[1].run(right[0].run(static_cast<double>(r)));
        acc += x * x + y * y;
        if (++count == kStep) {
            steps.push_back(acc / static_cast<double>(kStep));
            acc = 0.0;
            count = 0;
        }
    }
    // Flush detector tail for final inter-sample peaks.
    for (size_t i = 0; i < TruePeakDetector::kHalf; ++i) {
        true_peak = std::max(true_peak, detector.push(0.0f, 0.0f));
    }

    res.sample_peak_db = linear_to_db(static_cast<double>(sample_peak));
    res.true_peak_dbtp = linear_to_db(static_cast<double>(std::max(true_peak, sample_peak)));

    if (steps.size() < 4) {
        // Fallback for very short clips (<400ms): measure overall K-weighted power if audible.
        if (count > 0 || !steps.empty()) {
            double total_p = 0.0;
            for (double s : steps) total_p += s * static_cast<double>(kStep);
            total_p += acc;
            const double mean_p = total_p / static_cast<double>(frame_count);
            const double lu = power_to_lufs(mean_p);
            if (lu > -70.0) {
                res.valid = true;
                res.lufs = lu;
            }
        }
        return res;
    }

    std::vector<double> blocks;
    blocks.reserve(steps.size() - 3);
    for (size_t k = 0; k + 3 < steps.size(); ++k) {
        blocks.push_back(0.25 * (steps[k] + steps[k + 1] + steps[k + 2] + steps[k + 3]));
    }

    // Gate 1: Absolute threshold (-70 LUFS).
    std::vector<double> absolute;
    absolute.reserve(blocks.size());
    double abs_sum = 0.0;
    for (double b : blocks) {
        if (power_to_lufs(b) > -70.0) {
            absolute.push_back(b);
            abs_sum += b;
        }
    }
    if (absolute.empty()) return res;

    // Gate 2: Relative threshold (ungated average - 10 LU).
    const double rel_gate = power_to_lufs(abs_sum / static_cast<double>(absolute.size())) - 10.0;
    double gated_sum = 0.0;
    size_t gated_cnt = 0;
    for (double b : absolute) {
        if (power_to_lufs(b) > rel_gate) {
            gated_sum += b;
            ++gated_cnt;
        }
    }
    if (gated_cnt == 0) return res;

    res.valid = true;
    res.lufs = power_to_lufs(gated_sum / static_cast<double>(gated_cnt));
    return res;
}

// ============================================================================
// 4-Pass Iterative Loudness Normalization + True-Peak Brickwall Limiter
// ============================================================================

LoudnessResult normalize_loudness_lufs(
    std::vector<float>& interleaved_48k_stereo,
    double target_lufs,
    double ceiling_dbtp
) {
    const size_t total_frames = interleaved_48k_stereo.size() / 2;
    LoudnessResult initial = measure_loudness_bs1770(interleaved_48k_stereo.data(), total_frames);
    if (!initial.valid || total_frames == 0) {
        return initial;
    }

    // Reuse `interleaved_48k_stereo` in-place as the single trial buffer (peak memory 2x instead of 4x-5x).
    const std::vector<float> source = interleaved_48k_stereo;
    LoudnessResult best_res = initial;

    double gain_db = std::clamp(target_lufs - initial.lufs, -30.0, 30.0);
    for (int iter = 0; iter < 4; ++iter) {
        if (iter > 0) {
            std::memcpy(interleaved_48k_stereo.data(), source.data(), source.size() * sizeof(float));
        }
        scale_and_limit_inplace(interleaved_48k_stereo, gain_db, ceiling_dbtp);
        const LoudnessResult m = measure_loudness_bs1770(interleaved_48k_stereo.data(), total_frames);
        best_res = m;
        if (!m.valid) break;
        const double err = target_lufs - m.lufs;
        if (std::abs(err) <= 0.12) break;
        const double next_gain = std::clamp(gain_db + err, -30.0, 30.0);
        if (std::abs(next_gain - gain_db) < 0.05) break;
        gain_db = next_gain;
    }

    return best_res;
}

// ============================================================================
// 7-Stage Voice Isolation & Studio Vocal Polish
// ============================================================================

// Optional external neural denoiser hook (DeepFilterNet3 / dpdfnet CLI via DIRECTCUT_DEEPFILTER_EXE).
std::optional<std::vector<float>> try_external_neural_denoise(const std::vector<float>& input_48k_stereo) {
    const std::string exe_env = get_env_directcut("DEEPFILTER_EXE");
    if (exe_env.empty()) return std::nullopt;
    const std::filesystem::path exe_path(exe_env);
    std::error_code ec;
    if (!std::filesystem::exists(exe_path, ec)) return std::nullopt;

    const size_t total_frames = input_48k_stereo.size() / 2;
    if (total_frames == 0) return std::nullopt;

    const auto tmp_dir = std::filesystem::temp_directory_path(ec) / "directcut_denoise";
    std::filesystem::create_directories(tmp_dir, ec);
    const std::string tag = std::to_string(std::hash<size_t>{}(total_frames ^ reinterpret_cast<uintptr_t>(input_48k_stereo.data())));
    const auto in_wav = tmp_dir / ("in_" + tag + ".wav");
    const auto out_dir = tmp_dir / ("out_" + tag);
    std::filesystem::create_directories(out_dir, ec);
    const auto out_wav = out_dir / ("in_" + tag + ".wav");

    // Write 48kHz 16-bit stereo WAV
    {
        const uint32_t data_bytes = static_cast<uint32_t>(total_frames * 4u);
        const uint32_t riff_size = 36u + data_bytes;
        const uint32_t sr = 48000u, byte_rate = 192000u, fmt_sz = 16u;
        const uint16_t pcm_fmt = 1u, ch = 2u, align = 4u, bits = 16u;
        std::ofstream ofs(in_wav, std::ios::binary | std::ios::trunc);
        if (!ofs) return std::nullopt;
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
        std::vector<int16_t> s16(input_48k_stereo.size());
        for (size_t i = 0; i < input_48k_stereo.size(); ++i) {
            s16[i] = static_cast<int16_t>(std::lround(std::clamp(static_cast<double>(input_48k_stereo[i]), -1.0, 1.0) * 32767.0));
        }
        ofs.write(reinterpret_cast<const char*>(s16.data()), static_cast<std::streamsize>(s16.size() * 2));
    }

    int rc = -1;
#ifdef _WIN32
    {
        auto quote_warg = [](const std::wstring& s) -> std::wstring {
            std::wstring out = L"\"";
            for (wchar_t ch : s) {
                if (ch == L'"') out += L"\\\"";
                else out.push_back(ch);
            }
            out += L"\"";
            return out;
        };
        std::wstring cmdline = quote_warg(exe_path.wstring()) + L" -o " +
                               quote_warg(out_dir.wstring()) + L" " +
                               quote_warg(in_wav.wstring());
        STARTUPINFOW si{};
        si.cb = sizeof(si);
        PROCESS_INFORMATION pi{};
        if (CreateProcessW(
                exe_path.wstring().c_str(),
                cmdline.data(),
                nullptr, nullptr, FALSE,
                CREATE_NO_WINDOW,
                nullptr, nullptr, &si, &pi)) {
            WaitForSingleObject(pi.hProcess, 120000);
            DWORD exit_code = 1;
            if (GetExitCodeProcess(pi.hProcess, &exit_code)) {
                rc = static_cast<int>(exit_code);
            }
            CloseHandle(pi.hThread);
            CloseHandle(pi.hProcess);
        }
    }
#else
    {
        std::string exe_s = exe_path.string();
        std::string flag_s = "-o";
        std::string out_s = out_dir.string();
        std::string in_s = in_wav.string();
        char* argv[] = {exe_s.data(), flag_s.data(), out_s.data(), in_s.data(), nullptr};
        pid_t pid = 0;
        if (posix_spawn(&pid, exe_s.c_str(), nullptr, nullptr, argv, environ) == 0) {
            int status = 0;
            if (waitpid(pid, &status, 0) >= 0 && WIFEXITED(status)) {
                rc = WEXITSTATUS(status);
            }
        }
    }
#endif
    std::filesystem::remove(in_wav, ec);

    std::optional<std::vector<float>> result;
    if (rc == 0 && std::filesystem::exists(out_wav, ec)) {
        std::ifstream ifs(out_wav, std::ios::binary);
        if (ifs) {
            std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
            // Scan WAV chunks to locate "data"
            size_t pos = 12;
            uint16_t channels = 2, bits = 16;
            while (pos + 8 <= bytes.size()) {
                const uint32_t csz = static_cast<uint32_t>(bytes[pos + 4]) |
                                     (static_cast<uint32_t>(bytes[pos + 5]) << 8) |
                                     (static_cast<uint32_t>(bytes[pos + 6]) << 16) |
                                     (static_cast<uint32_t>(bytes[pos + 7]) << 24);
                if (std::memcmp(&bytes[pos], "fmt ", 4) == 0 && pos + 24 <= bytes.size()) {
                    channels = static_cast<uint16_t>(bytes[pos + 10] | (bytes[pos + 11] << 8));
                    bits = static_cast<uint16_t>(bytes[pos + 22] | (bytes[pos + 23] << 8));
                } else if (std::memcmp(&bytes[pos], "data", 4) == 0 && bits == 16 && (channels == 1 || channels == 2)) {
                    const size_t data_off = pos + 8;
                    const size_t avail = std::min<size_t>(csz, bytes.size() - data_off);
                    const size_t n_frames = avail / (2u * channels);
                    std::vector<float> out_pcm(total_frames * 2, 0.0f);
                    const auto* s16 = reinterpret_cast<const int16_t*>(bytes.data() + data_off);
                    for (size_t i = 0; i < std::min(total_frames, n_frames); ++i) {
                        if (channels == 2) {
                            out_pcm[i * 2] = static_cast<float>(s16[i * 2]) / 32768.0f;
                            out_pcm[i * 2 + 1] = static_cast<float>(s16[i * 2 + 1]) / 32768.0f;
                        } else {
                            const float m = static_cast<float>(s16[i]) / 32768.0f;
                            out_pcm[i * 2] = m;
                            out_pcm[i * 2 + 1] = m;
                        }
                    }
                    result = std::move(out_pcm);
                    break;
                }
                pos += 8u + csz + (csz & 1u);
            }
        }
    }
    std::filesystem::remove_all(out_dir, ec);
    return result;
}

namespace {

std::mutex g_enhance_prog_mu;
std::unordered_map<std::string, VoiceEnhanceProgress> g_enhance_progress;
std::string g_last_enhance_asset_id;
std::atomic<uint64_t> g_enhance_tmp_seq{0};
std::atomic<NeuralStemSeparatorFn> g_neural_stem_separator{nullptr};

std::string normalize_stem_engine(const std::string& raw) {
    std::string low;
    low.reserve(raw.size());
    for (unsigned char c : raw) {
        low.push_back(static_cast<char>(std::tolower(c)));
    }
    if (low == "dsp" || low == "spleeter") return low;
    return "auto";
}

bool write_text_atomic(const std::filesystem::path& path, const std::string& text) {
    std::error_code ec;
    if (!path.parent_path().empty()) {
        std::filesystem::create_directories(path.parent_path(), ec);
    }
    const uint64_t seq = g_enhance_tmp_seq.fetch_add(1, std::memory_order_relaxed);
    const size_t tid_h = std::hash<std::thread::id>{}(std::this_thread::get_id());
    std::filesystem::path tmp = path;
    tmp += ".tmp." + std::to_string(seq) + "." + std::to_string(tid_h);
    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
        ofs.write(text.data(), static_cast<std::streamsize>(text.size()));
        ofs.flush();
        if (!ofs) {
            std::filesystem::remove(tmp, ec);
            return false;
        }
    }
    std::filesystem::remove(path, ec);
    std::filesystem::rename(tmp, path, ec);
    if (ec) {
        std::filesystem::remove(tmp, ec);
        return false;
    }
    return true;
}

std::string read_text_trimmed(const std::filesystem::path& path) {
    std::ifstream ifs(path, std::ios::binary);
    if (!ifs) return {};
    std::string content((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
    while (!content.empty() && (content.back() == '\r' || content.back() == '\n' || content.back() == ' ' || content.back() == '\t')) {
        content.pop_back();
    }
    size_t start = 0;
    while (start < content.size() && (content[start] == ' ' || content[start] == '\t' || content[start] == '\r' || content[start] == '\n')) {
        ++start;
    }
    return content.substr(start);
}

void update_enhance_progress(
    const std::string& asset_id,
    double progress,
    const std::string& stage,
    bool active,
    bool done,
    bool from_cache = false,
    bool cancelled = false
) {
    if (asset_id.empty()) return;
    std::lock_guard<std::mutex> lk(g_enhance_prog_mu);
    auto& p = g_enhance_progress[asset_id];
    p.asset_id = asset_id;
    p.progress = std::clamp(progress, 0.0, 1.0);
    p.stage = stage;
    p.active = active;
    p.done = done;
    p.from_cache = from_cache;
    p.cancelled = cancelled;
    g_last_enhance_asset_id = asset_id;
}

std::string sanitize_cache_key(const std::string& raw) {
    std::string out;
    out.reserve(raw.size());
    for (unsigned char c : raw) {
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '-') {
            out.push_back(static_cast<char>(c));
        } else {
            out.push_back('_');
        }
    }
    if (out.size() > 96) {
        uint64_t h = 14695981039346656037ULL;
        for (unsigned char c : raw) { h ^= c; h *= 1099511628211ULL; }
        std::ostringstream oss;
        oss << out.substr(0, 64) << "_" << std::hex << std::setw(16) << std::setfill('0') << h;
        return oss.str();
    }
    return out;
}

bool write_wav_f32_atomic(const std::filesystem::path& path, const std::vector<float>& stereo_48k) {
    if (stereo_48k.empty() || (stereo_48k.size() % 2) != 0) return false;
    std::error_code ec;
    std::filesystem::create_directories(path.parent_path(), ec);
    const uint64_t seq = g_enhance_tmp_seq.fetch_add(1, std::memory_order_relaxed);
    const size_t tid_h = std::hash<std::thread::id>{}(std::this_thread::get_id());
    std::filesystem::path tmp = path;
    tmp += ".tmp." + std::to_string(seq) + "." + std::to_string(tid_h);
    const uint32_t data_bytes = static_cast<uint32_t>(stereo_48k.size() * sizeof(float));
    const uint32_t riff_size = 36u + data_bytes;
    const uint32_t sr = 48000u, byte_rate = 48000u * 2u * 4u, fmt_sz = 16u;
    const uint16_t pcm_fmt = 3u; // IEEE_FLOAT
    const uint16_t ch = 2u, align = 8u, bits = 32u;
    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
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
        ofs.write(reinterpret_cast<const char*>(stereo_48k.data()), static_cast<std::streamsize>(data_bytes));
        ofs.flush();
        if (!ofs) {
            std::filesystem::remove(tmp, ec);
            return false;
        }
    }
    std::filesystem::remove(path, ec);
    std::filesystem::rename(tmp, path, ec);
    if (ec) {
        std::filesystem::remove(tmp, ec);
        return false;
    }
    return true;
}

bool read_wav_f32(const std::filesystem::path& path, std::vector<float>& out, size_t expected_samples) {
    std::ifstream ifs(path, std::ios::binary);
    if (!ifs) return false;
    char hdr[44]{};
    ifs.read(hdr, 44);
    if (!ifs || std::memcmp(hdr, "RIFF", 4) != 0 || std::memcmp(hdr + 8, "WAVE", 4) != 0 ||
        std::memcmp(hdr + 12, "fmt ", 4) != 0 || std::memcmp(hdr + 36, "data", 4) != 0) {
        return false;
    }
    uint16_t fmt = 0, ch = 0, bits = 0;
    uint32_t data_bytes = 0;
    std::memcpy(&fmt, hdr + 20, 2);
    std::memcpy(&ch, hdr + 22, 2);
    std::memcpy(&bits, hdr + 34, 2);
    std::memcpy(&data_bytes, hdr + 40, 4);
    if (fmt != 3u || ch != 2u || bits != 32u) return false;
    const size_t n_samples = data_bytes / sizeof(float);
    if (expected_samples > 0 && n_samples != expected_samples) return false;
    out.resize(n_samples);
    ifs.read(reinterpret_cast<char*>(out.data()), static_cast<std::streamsize>(data_bytes));
    return static_cast<bool>(ifs);
}

} // namespace

std::string voice_enhance_cache_dir() {
    std::filesystem::path root;
    if (const std::string env_dir = get_env_directcut("CACHE_DIR"); !env_dir.empty()) {
        root = utf8_to_path(env_dir) / "enhance";
    } else {
        std::error_code ec;
        root = std::filesystem::temp_directory_path(ec) / "directcut_cache" / "enhance";
    }
    std::error_code ec;
    std::filesystem::create_directories(root, ec);
    return path_to_utf8(root);
}

VoiceEnhanceProgress get_voice_enhance_progress(const std::string& asset_id) {
    std::lock_guard<std::mutex> lk(g_enhance_prog_mu);
    if (!asset_id.empty()) {
        auto it = g_enhance_progress.find(asset_id);
        if (it != g_enhance_progress.end()) return it->second;
        VoiceEnhanceProgress empty;
        empty.asset_id = asset_id;
        return empty;
    }
    // If asset_id is empty, prefer an active job; otherwise return the genuinely most-recent entry.
    for (const auto& [_, p] : g_enhance_progress) {
        if (p.active) return p;
    }
    if (!g_last_enhance_asset_id.empty()) {
        auto it = g_enhance_progress.find(g_last_enhance_asset_id);
        if (it != g_enhance_progress.end()) return it->second;
    }
    return {};
}

void register_neural_stem_separator(NeuralStemSeparatorFn fn) {
    g_neural_stem_separator.store(fn, std::memory_order_release);
}

bool has_neural_stem_separator() {
    return g_neural_stem_separator.load(std::memory_order_acquire) != nullptr;
}

VoiceIsolationStems build_voice_isolation_stems_ex(
    const std::vector<float>& original_48k_stereo,
    const VoiceEnhanceOptions& opts
) {
    VoiceIsolationStems out;
    const size_t total_frames = original_48k_stereo.size() / 2;
    if (total_frames == 0) return out;

    const auto is_cancelled = [&]() -> bool {
        return opts.cancel_flag && opts.cancel_flag->load(std::memory_order_acquire);
    };
    const auto report = [&](double prog, const std::string& stage, bool active, bool done, bool from_cache = false, bool cancelled = false) {
        update_enhance_progress(opts.asset_id, prog, stage, active, done, from_cache, cancelled);
        if (opts.on_progress) opts.on_progress(std::clamp(prog, 0.0, 1.0), stage);
    };

    const std::string req_engine = normalize_stem_engine(opts.stem_engine);
    const bool has_cache_key = opts.use_disk_cache && !opts.cache_key.empty();
    const std::filesystem::path cache_dir = has_cache_key
        ? utf8_to_path(voice_enhance_cache_dir())
        : std::filesystem::path{};

    // 0A. Try registered neural 2-stem separator (Spleeter FP16 ONNX) when stem_engine != "dsp".
    if (req_engine != "dsp") {
        const NeuralStemSeparatorFn neural_fn = g_neural_stem_separator.load(std::memory_order_acquire);
        if (neural_fn != nullptr) {
            const std::string spleeter_key = has_cache_key ? sanitize_cache_key(opts.cache_key + "_spleeter") : "";
            const auto sp_voice_path = !cache_dir.empty() ? (cache_dir / (spleeter_key + "-voice.wav")) : std::filesystem::path{};
            const auto sp_rest_path  = !cache_dir.empty() ? (cache_dir / (spleeter_key + "-rest.wav"))  : std::filesystem::path{};
            const auto sp_meta_path  = !cache_dir.empty() ? (cache_dir / (spleeter_key + "-backend.txt")) : std::filesystem::path{};

            if (!cache_dir.empty()) {
                std::vector<float> cached_voice, cached_rest;
                if (read_wav_f32(sp_voice_path, cached_voice, original_48k_stereo.size()) &&
                    read_wav_f32(sp_rest_path, cached_rest, original_48k_stereo.size())) {
                    const std::string meta_backend = read_text_trimmed(sp_meta_path);
                    out.voice = std::move(cached_voice);
                    out.rest = std::move(cached_rest);
                    out.used_external_neural = true;
                    out.loaded_from_cache = true;
                    out.backend_used = meta_backend.empty() ? std::string("spleeter_fp16_onnx") : meta_backend;
                    report(1.0, "cached", false, true, true, false);
                    return out;
                }
            }

            if (is_cancelled()) {
                out.cancelled = true;
                report(0.0, "cancelled", false, false, false, true);
                return out;
            }
            report(0.05, "denoise", true, false, false, false);

            std::vector<float> neural_v;
            std::vector<float> neural_a;
            std::string backend;
            std::string neural_err;
            if (neural_fn(original_48k_stereo, neural_v, neural_a, &backend, &neural_err) &&
                neural_v.size() == original_48k_stereo.size() &&
                neural_a.size() == original_48k_stereo.size()) {
                if (is_cancelled()) {
                    out.cancelled = true;
                    report(0.95, "cancelled", false, false, false, true);
                    return out;
                }
                out.voice = std::move(neural_v);
                out.rest = std::move(neural_a);
                out.used_external_neural = true;
                out.backend_used = backend.empty() ? std::string("spleeter_fp16_onnx") : backend;
                if (!cache_dir.empty()) {
                    write_wav_f32_atomic(sp_voice_path, out.voice);
                    write_wav_f32_atomic(sp_rest_path, out.rest);
                    write_text_atomic(sp_meta_path, out.backend_used);
                }
                report(1.0, "done", false, true, false, false);
                return out;
            }
        }
    }

    // Separate disk cache namespace by stem_engine so "dsp" and "spleeter" never cross-contaminate,
    // while keeping "auto" DSP fallback compatible with `<key>-voice.wav` / `<key>-rest.wav`.
    const std::string key_sanitized = !has_cache_key
        ? std::string{}
        : (req_engine == "auto" ? sanitize_cache_key(opts.cache_key) : sanitize_cache_key(opts.cache_key + "_dsp"));
    const auto voice_path = !cache_dir.empty() ? (cache_dir / (key_sanitized + "-voice.wav")) : std::filesystem::path{};
    const auto rest_path  = !cache_dir.empty() ? (cache_dir / (key_sanitized + "-rest.wav"))  : std::filesystem::path{};
    const auto meta_path  = !cache_dir.empty() ? (cache_dir / (key_sanitized + "-backend.txt")) : std::filesystem::path{};

    // 0B. Check persistent disk stem cache (`<key>-voice.wav` & `<key>-rest.wav`).
    if (!cache_dir.empty()) {
        std::vector<float> cached_voice, cached_rest;
        if (read_wav_f32(voice_path, cached_voice, original_48k_stereo.size()) &&
            read_wav_f32(rest_path, cached_rest, original_48k_stereo.size())) {
            const std::string meta_backend = read_text_trimmed(meta_path);
            out.voice = std::move(cached_voice);
            out.rest = std::move(cached_rest);
            out.loaded_from_cache = true;
            out.backend_used = meta_backend.empty() ? std::string("native_7stage") : meta_backend;
            out.used_external_neural = (out.backend_used != "native_7stage");
            report(1.0, "cached", false, true, true, false);
            return out;
        }
    }

    report(0.05, "denoise", true, false, false, false);
    if (is_cancelled()) {
        out.cancelled = true;
        report(0.0, "cancelled", false, false, false, true);
        return out;
    }

    // Stage 1: Voice isolation (external neural denoiser if DIRECTCUT_DEEPFILTER_EXE is configured, else native MMSE-LSA).
    std::vector<float> unaligned;
    if (auto neural = try_external_neural_denoise(original_48k_stereo)) {
        unaligned = std::move(*neural);
        out.used_external_neural = true;
        out.backend_used = "deepfilter_cli";
    } else {
        unaligned = native_spectral_voice_isolation(original_48k_stereo);
        out.backend_used = "native_7stage";
    }

    if (is_cancelled()) {
        out.cancelled = true;
        report(0.25, "cancelled", false, false, false, true);
        return out;
    }
    report(0.30, "align_pass1", true, false, false, false);

    // Stage 2: 2nd-difference cross-correlation latency alignment (pass 1).
    const int lag = estimate_offset_frames(original_48k_stereo, unaligned);
    const std::vector<float> isolated = shift_stereo_frames(unaligned, lag);

    // Stage 3: Residual background stem (`rest = original - isolated`) & 7-band vocal tone profiling.
    out.rest.resize(original_48k_stereo.size(), 0.0f);
    for (size_t i = 0; i < original_48k_stereo.size(); ++i) {
        out.rest[i] = original_48k_stereo[i] - isolated[i];
    }
    const auto bands = analyze_voice_7bands(isolated);

    if (is_cancelled()) {
        out.cancelled = true;
        report(0.45, "cancelled", false, false, false, true);
        return out;
    }
    report(0.50, "vocal_polish", true, false, false, false);

    // Stage 4: Loudness measurement & pre-leveling to original loudness.
    const auto iso_lu = measure_loudness_bs1770(isolated.data(), total_frames);
    if (!iso_lu.valid) {
        out.voice = isolated;
        report(1.0, "done", false, true, false, false);
        return out;
    }
    const auto orig_lu = measure_loudness_bs1770(original_48k_stereo.data(), total_frames);
    const double target_lu = orig_lu.valid ? orig_lu.lufs : iso_lu.lufs;

    std::vector<float> polished = isolated;
    scale_and_limit_inplace(polished, std::clamp(target_lu - iso_lu.lufs, -18.0, 18.0), -1.0);

    // Stage 5: 6-band studio vocal EQ + gentle dynamics processor.
    apply_studio_vocal_polish_inplace(polished, bands, iso_lu.lufs);

    if (is_cancelled()) {
        out.cancelled = true;
        report(0.70, "cancelled", false, false, false, true);
        return out;
    }
    report(0.72, "align_pass2", true, false, false, false);

    // Stage 5.5 (v1.4.0): Secondary 2nd-difference cross-correlation latency alignment after IIR EQ/dynamics
    // to eliminate sub-millisecond group delay drift before mixing with `rest` and high-frequency air.
    const int lag2 = estimate_offset_frames(isolated, polished);
    if (lag2 != 0 && std::abs(lag2) <= 256) {
        polished = shift_stereo_frames(polished, lag2);
    }

    report(0.85, "air_and_loudness", true, false, false, false);

    // Stage 6: Gated high-frequency air recovery (>10.5kHz above pause hiss floor).
    add_gated_air_inplace(polished, original_48k_stereo, isolated, iso_lu.lufs);

    // Stage 7: Final loudness calibration + -1.0 dBTP true-peak brickwall limiter.
    const auto post_lu = measure_loudness_bs1770(polished.data(), total_frames);
    if (post_lu.valid) {
        scale_and_limit_inplace(polished, std::clamp(target_lu - post_lu.lufs, -18.0, 18.0), -1.0);
    } else {
        apply_true_peak_limiter_inplace(polished, -1.0);
    }

    out.voice = std::move(polished);

    // Persist stems atomically to `<cache_dir>/<key>-voice.wav` and `<key>-rest.wav`.
    if (!cache_dir.empty() && !is_cancelled()) {
        write_wav_f32_atomic(voice_path, out.voice);
        write_wav_f32_atomic(rest_path, out.rest);
        if (out.backend_used != "native_7stage") {
            write_text_atomic(meta_path, out.backend_used);
        }
    }
    report(1.0, "done", false, true, false, false);
    return out;
}

VoiceIsolationStems build_voice_isolation_stems(const std::vector<float>& original_48k_stereo) {
    return build_voice_isolation_stems_ex(original_48k_stereo, {});
}

std::vector<float> mix_voice_isolation_stems(const VoiceIsolationStems& stems, double amount_0_100) {
    const size_t n = std::min(stems.voice.size(), stems.rest.size());
    std::vector<float> out(n, 0.0f);
    const float wet = static_cast<float>(std::clamp(amount_0_100 / 100.0, 0.0, 1.0));
    const float bg_gain = 1.0f - wet;
    for (size_t i = 0; i < n; ++i) {
        out[i] = std::clamp(stems.voice[i] + stems.rest[i] * bg_gain, -1.0f, 1.0f);
    }
    return out;
}

std::vector<float> mix_voice_isolation_stems_dual(
    const VoiceIsolationStems& stems,
    double vocal_gain_0_200,
    double background_gain_0_200
) {
    const size_t n = std::min(stems.voice.size(), stems.rest.size());
    std::vector<float> out(n, 0.0f);
    const float vg = static_cast<float>(std::clamp(vocal_gain_0_200 / 100.0, 0.0, 2.0));
    const float bg = static_cast<float>(std::clamp(background_gain_0_200 / 100.0, 0.0, 2.0));
    for (size_t i = 0; i < n; ++i) {
        out[i] = std::clamp(stems.voice[i] * vg + stems.rest[i] * bg, -1.0f, 1.0f);
    }
    return out;
}

std::pair<float, float> resolve_voice_isolation_gains(const VoiceIsolation& vi) {
    if (!vi.on) return {1.0f, 1.0f};
    const std::string mode = vi.sep_mode.value_or("");
    auto norm_gain = [](double raw, double fallback) -> float {
        if (!std::isfinite(raw)) return static_cast<float>(fallback);
        // Core/room_io stores linear multiplier in [0.0, 4.0]; if a caller passes >4.0 treat as 0..200 percent.
        const double lin = (raw > 4.0) ? (raw / 100.0) : raw;
        return static_cast<float>(std::clamp(lin, 0.0, 4.0));
    };
    const float default_bg = static_cast<float>(1.0 - std::clamp(vi.amount / 100.0, 0.0, 1.0));
    if (mode == "vocals_only") {
        const float vg = vi.vocal_gain.has_value() ? norm_gain(*vi.vocal_gain, 1.0) : 1.0f;
        return {vg, 0.0f};
    }
    if (mode == "remove_vocals") {
        const float bg = vi.background_gain.has_value() ? norm_gain(*vi.background_gain, 1.0) : 1.0f;
        return {0.0f, bg};
    }
    if (mode == "custom" || vi.vocal_gain.has_value() || vi.background_gain.has_value()) {
        const float vg = vi.vocal_gain.has_value() ? norm_gain(*vi.vocal_gain, 1.0) : 1.0f;
        const float bg = vi.background_gain.has_value() ? norm_gain(*vi.background_gain, default_bg) : default_bg;
        return {vg, bg};
    }
    return {1.0f, default_bg};
}

bool is_voice_isolation_active(const VoiceIsolation& vi) {
    if (!vi.on) return false;
    if (vi.sep_mode.has_value() &&
        (*vi.sep_mode == "vocals_only" || *vi.sep_mode == "remove_vocals" || *vi.sep_mode == "custom")) {
        return true;
    }
    if (vi.vocal_gain.has_value() || vi.background_gain.has_value()) {
        return true;
    }
    return vi.amount > 0.5;
}

std::vector<float> mix_voice_isolation_stems_config(const VoiceIsolationStems& stems, const VoiceIsolation& vi) {
    const auto [vg, bg] = resolve_voice_isolation_gains(vi);
    const size_t n = std::min(stems.voice.size(), stems.rest.size());
    std::vector<float> out(n, 0.0f);
    for (size_t i = 0; i < n; ++i) {
        out[i] = std::clamp(stems.voice[i] * vg + stems.rest[i] * bg, -1.0f, 1.0f);
    }
    return out;
}

bool write_wav_pcm16_atomic(const std::string& wav_path, const std::vector<float>& interleaved_48k_stereo) {
    if (wav_path.empty() || interleaved_48k_stereo.empty() || (interleaved_48k_stereo.size() % 2) != 0) {
        return false;
    }
    const std::filesystem::path target = utf8_to_path(wav_path);
    std::error_code ec;
    if (!target.parent_path().empty()) {
        std::filesystem::create_directories(target.parent_path(), ec);
    }
    const uint64_t seq = g_enhance_tmp_seq.fetch_add(1, std::memory_order_relaxed);
    const size_t tid_h = std::hash<std::thread::id>{}(std::this_thread::get_id());
    std::filesystem::path tmp = target;
    tmp += ".tmp." + std::to_string(seq) + "." + std::to_string(tid_h);

    const size_t n_samples = interleaved_48k_stereo.size();
    if (n_samples > (0xFFFFFFFFULL - 36ULL) / sizeof(int16_t)) {
        return false;
    }
    const uint32_t data_bytes = static_cast<uint32_t>(n_samples * sizeof(int16_t));
    const uint32_t riff_size = 36u + data_bytes;
    const uint32_t sr = 48000u;
    const uint32_t byte_rate = 48000u * 2u * 2u;
    const uint32_t fmt_sz = 16u;
    const uint16_t pcm_fmt = 1u;
    const uint16_t ch = 2u;
    const uint16_t align = 4u;
    const uint16_t bits = 16u;

    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
        ofs.write("RIFF", 4);
        ofs.write(reinterpret_cast<const char*>(&riff_size), 4);
        ofs.write("WAVE", 4);
        ofs.write("fmt ", 4);
        ofs.write(reinterpret_cast<const char*>(&fmt_sz), 4);
        ofs.write(reinterpret_cast<const char*>(&pcm_fmt), 2);
        ofs.write(reinterpret_cast<const char*>(&ch), 2);
        ofs.write(reinterpret_cast<const char*>(&sr), 4);
        ofs.write(reinterpret_cast<const char*>(&byte_rate), 4);
        ofs.write(reinterpret_cast<const char*>(&align), 2);
        ofs.write(reinterpret_cast<const char*>(&bits), 2);
        ofs.write("data", 4);
        ofs.write(reinterpret_cast<const char*>(&data_bytes), 4);

        constexpr size_t kChunk = 16384;
        std::vector<int16_t> buf(std::min(kChunk, n_samples));
        size_t pos = 0;
        while (pos < n_samples) {
            const size_t take = std::min(kChunk, n_samples - pos);
            for (size_t i = 0; i < take; ++i) {
                const double s = std::clamp(static_cast<double>(interleaved_48k_stereo[pos + i]), -1.0, 1.0);
                buf[i] = static_cast<int16_t>(std::lround(s * 32767.0));
            }
            ofs.write(reinterpret_cast<const char*>(buf.data()), static_cast<std::streamsize>(take * sizeof(int16_t)));
            pos += take;
        }
        ofs.flush();
        if (!ofs) {
            std::filesystem::remove(tmp, ec);
            return false;
        }
    }
    std::filesystem::remove(target, ec);
    std::filesystem::rename(tmp, target, ec);
    if (ec) {
        std::filesystem::remove(tmp, ec);
        return false;
    }
    return true;
}

std::vector<float> decode_audio_file_48k_stereo(const std::string& file_path, double max_seconds) {
    std::vector<float> pcm;
    if (file_path.empty()) return pcm;

    // Fast path for standard 48kHz WAV files (PCM16 or float32, mono or stereo) without FFmpeg overhead.
    {
        const auto p = utf8_to_path(file_path);
        std::ifstream ifs(p, std::ios::binary);
        if (ifs) {
            char hdr12[12]{};
            ifs.read(hdr12, 12);
            if (ifs && std::memcmp(hdr12, "RIFF", 4) == 0 && std::memcmp(hdr12 + 8, "WAVE", 4) == 0) {
                uint16_t fmt = 0, ch = 0, bits = 0;
                uint32_t sr = 0;
                bool found_fmt = false;
                while (ifs) {
                    char chdr[8]{};
                    ifs.read(chdr, 8);
                    if (!ifs) break;
                    const uint32_t csz = static_cast<uint32_t>(static_cast<unsigned char>(chdr[4])) |
                                         (static_cast<uint32_t>(static_cast<unsigned char>(chdr[5])) << 8) |
                                         (static_cast<uint32_t>(static_cast<unsigned char>(chdr[6])) << 16) |
                                         (static_cast<uint32_t>(static_cast<unsigned char>(chdr[7])) << 24);
                    if (std::memcmp(chdr, "fmt ", 4) == 0 && csz >= 16) {
                        std::vector<uint8_t> fbuf(csz);
                        ifs.read(reinterpret_cast<char*>(fbuf.data()), csz);
                        if (!ifs) break;
                        fmt = static_cast<uint16_t>(fbuf[0] | (fbuf[1] << 8));
                        ch = static_cast<uint16_t>(fbuf[2] | (fbuf[3] << 8));
                        sr = static_cast<uint32_t>(fbuf[4]) |
                             (static_cast<uint32_t>(fbuf[5]) << 8) |
                             (static_cast<uint32_t>(fbuf[6]) << 16) |
                             (static_cast<uint32_t>(fbuf[7]) << 24);
                        bits = static_cast<uint16_t>(fbuf[14] | (fbuf[15] << 8));
                        found_fmt = true;
                        if (csz & 1u) ifs.seekg(1, std::ios::cur);
                    } else if (std::memcmp(chdr, "data", 4) == 0 && found_fmt && sr == 48000u &&
                               (ch == 1u || ch == 2u) && ((fmt == 1u && bits == 16u) || (fmt == 3u && bits == 32u))) {
                        const size_t bpf = (bits / 8u) * ch;
                        const size_t max_frames = static_cast<size_t>(std::max(1.0, max_seconds) * 48000.0);
                        const size_t total_frames = std::min(max_frames, static_cast<size_t>(csz) / bpf);
                        if (total_frames > 0) {
                            pcm.resize(total_frames * 2);
                            if (fmt == 1u) {
                                std::vector<int16_t> s16(total_frames * ch);
                                ifs.read(reinterpret_cast<char*>(s16.data()), static_cast<std::streamsize>(s16.size() * 2));
                                const size_t got_frames = static_cast<size_t>(ifs.gcount()) / bpf;
                                pcm.resize(got_frames * 2);
                                for (size_t i = 0; i < got_frames; ++i) {
                                    if (ch == 2) {
                                        pcm[i * 2] = static_cast<float>(s16[i * 2]) / 32768.0f;
                                        pcm[i * 2 + 1] = static_cast<float>(s16[i * 2 + 1]) / 32768.0f;
                                    } else {
                                        const float m = static_cast<float>(s16[i]) / 32768.0f;
                                        pcm[i * 2] = m;
                                        pcm[i * 2 + 1] = m;
                                    }
                                }
                            } else {
                                std::vector<float> f32(total_frames * ch);
                                ifs.read(reinterpret_cast<char*>(f32.data()), static_cast<std::streamsize>(f32.size() * sizeof(float)));
                                const size_t got_frames = static_cast<size_t>(ifs.gcount()) / bpf;
                                pcm.resize(got_frames * 2);
                                for (size_t i = 0; i < got_frames; ++i) {
                                    if (ch == 2) {
                                        pcm[i * 2] = f32[i * 2];
                                        pcm[i * 2 + 1] = f32[i * 2 + 1];
                                    } else {
                                        pcm[i * 2] = f32[i];
                                        pcm[i * 2 + 1] = f32[i];
                                    }
                                }
                            }
                            if (!pcm.empty()) return pcm;
                        }
                        break;
                    } else {
                        ifs.seekg(static_cast<std::streamoff>(csz + (csz & 1u)), std::ios::cur);
                    }
                }
            }
        }
    }

    // General FFmpeg 9.1 LGPL decoder (handles MP4/MOV/MKV/MP3/AAC/FLAC/OGG/arbitrary sample-rate WAV).
    AVFormatContext* fmt = nullptr;
    if (avformat_open_input(&fmt, file_path.c_str(), nullptr, nullptr) < 0 || !fmt) {
        return {};
    }
    if (avformat_find_stream_info(fmt, nullptr) < 0) {
        avformat_close_input(&fmt);
        return {};
    }
    const int a_idx = av_find_best_stream(fmt, AVMEDIA_TYPE_AUDIO, -1, -1, nullptr, 0);
    if (a_idx < 0) {
        avformat_close_input(&fmt);
        return {};
    }
    AVStream* as = fmt->streams[a_idx];
    const AVCodec* dec = avcodec_find_decoder(as->codecpar->codec_id);
    if (!dec) {
        avformat_close_input(&fmt);
        return {};
    }
    AVCodecContext* ctx = avcodec_alloc_context3(dec);
    if (!ctx || avcodec_parameters_to_context(ctx, as->codecpar) < 0 || avcodec_open2(ctx, dec, nullptr) < 0) {
        if (ctx) avcodec_free_context(&ctx);
        avformat_close_input(&fmt);
        return {};
    }

    SwrContext* swr = nullptr;
    AVChannelLayout out_ch = AV_CHANNEL_LAYOUT_STEREO;
    AVChannelLayout in_ch = ctx->ch_layout;
    if (in_ch.nb_channels <= 0) {
        av_channel_layout_default(&in_ch, 2);
    }
    if (swr_alloc_set_opts2(&swr, &out_ch, AV_SAMPLE_FMT_FLT, 48000,
                            &in_ch, ctx->sample_fmt, ctx->sample_rate, 0, nullptr) < 0 ||
        swr_init(swr) < 0) {
        if (swr) swr_free(&swr);
        avcodec_free_context(&ctx);
        avformat_close_input(&fmt);
        return {};
    }

    const size_t max_frames = static_cast<size_t>(std::max(1.0, max_seconds) * 48000.0);
    if (fmt->duration != AV_NOPTS_VALUE && fmt->duration > 0) {
        const double est_sec = std::min(max_seconds, static_cast<double>(fmt->duration) / AV_TIME_BASE);
        pcm.reserve(static_cast<size_t>(std::max(1.0, est_sec) * 48000.0) * 2 + 4096);
    }

    AVPacket* pkt = av_packet_alloc();
    AVFrame* frame = av_frame_alloc();
    std::vector<float> tmp;

    auto drain_frame = [&](AVFrame* f) {
        const int out_cap = swr_get_out_samples(swr, f ? f->nb_samples : 0) + 64;
        if (out_cap <= 0) return;
        tmp.resize(static_cast<size_t>(out_cap) * 2);
        uint8_t* out_ptrs[1] = {reinterpret_cast<uint8_t*>(tmp.data())};
        const uint8_t** in_ptrs = f ? const_cast<const uint8_t**>(f->extended_data) : nullptr;
        const int got = swr_convert(swr, out_ptrs, out_cap, in_ptrs, f ? f->nb_samples : 0);
        if (got > 0) {
            const size_t cur_frames = pcm.size() / 2;
            const size_t take = std::min(static_cast<size_t>(got), max_frames > cur_frames ? max_frames - cur_frames : 0);
            pcm.insert(pcm.end(), tmp.begin(), tmp.begin() + static_cast<ptrdiff_t>(take * 2));
        }
    };

    while (av_read_frame(fmt, pkt) >= 0) {
        if (pkt->stream_index == a_idx) {
            if (avcodec_send_packet(ctx, pkt) >= 0) {
                while (avcodec_receive_frame(ctx, frame) >= 0) {
                    drain_frame(frame);
                    av_frame_unref(frame);
                }
            }
        }
        av_packet_unref(pkt);
        if (pcm.size() / 2 >= max_frames) break;
    }
    avcodec_send_packet(ctx, nullptr);
    while (avcodec_receive_frame(ctx, frame) >= 0) {
        drain_frame(frame);
        av_frame_unref(frame);
    }
    drain_frame(nullptr);

    av_frame_free(&frame);
    av_packet_free(&pkt);
    swr_free(&swr);
    avcodec_free_context(&ctx);
    avformat_close_input(&fmt);
    return pcm;
}

namespace {

// Optional 2-stem ONNX / external CLI hook (`DIRECTCUT_STEM_ONNX_EXE` or `DIRECTCUT_STEM_ONNX_MODEL`).
std::optional<VoiceIsolationStems> try_external_2stem_onnx(const std::vector<float>& original_48k_stereo) {
    if (original_48k_stereo.empty()) return std::nullopt;

    const std::string exe_env = get_env_directcut("STEM_ONNX_EXE");
    const std::string model_env = get_env_directcut("STEM_ONNX_MODEL");
    std::error_code ec;

    if (!exe_env.empty() && std::filesystem::exists(utf8_to_path(exe_env), ec)) {
        const auto tmp_dir = std::filesystem::temp_directory_path(ec) / "directcut_stem_onnx";
        std::filesystem::create_directories(tmp_dir, ec);
        const uint64_t seq = g_enhance_tmp_seq.fetch_add(1, std::memory_order_relaxed);
        const auto in_wav = tmp_dir / ("in_" + std::to_string(seq) + ".wav");
        const auto voc_wav = tmp_dir / ("voc_" + std::to_string(seq) + ".wav");
        const auto bg_wav = tmp_dir / ("bg_" + std::to_string(seq) + ".wav");
        if (write_wav_pcm16_atomic(path_to_utf8(in_wav), original_48k_stereo)) {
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
            std::wstring cmdline = quote_warg(utf8_to_path(exe_env).wstring()) + L" " +
                                   quote_warg(in_wav.wstring()) + L" " +
                                   quote_warg(voc_wav.wstring()) + L" " +
                                   quote_warg(bg_wav.wstring());
            if (!model_env.empty()) {
                cmdline += L" " + quote_warg(utf8_to_path(model_env).wstring());
            }
            STARTUPINFOW si{};
            si.cb = sizeof(si);
            PROCESS_INFORMATION pi{};
            if (CreateProcessW(utf8_to_path(exe_env).wstring().c_str(), cmdline.data(),
                               nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi)) {
                WaitForSingleObject(pi.hProcess, 180000);
                DWORD exit_code = 1;
                if (GetExitCodeProcess(pi.hProcess, &exit_code)) rc = static_cast<int>(exit_code);
                CloseHandle(pi.hThread);
                CloseHandle(pi.hProcess);
            }
#else
            std::string exe_s = exe_env;
            std::string in_s = path_to_utf8(in_wav);
            std::string voc_s = path_to_utf8(voc_wav);
            std::string bg_s = path_to_utf8(bg_wav);
            std::string mod_s = model_env;
            char* argv[] = {
                exe_s.data(), in_s.data(), voc_s.data(), bg_s.data(),
                mod_s.empty() ? nullptr : mod_s.data(), nullptr
            };
            pid_t pid = 0;
            if (posix_spawn(&pid, exe_s.c_str(), nullptr, nullptr, argv, environ) == 0) {
                int status = 0;
                if (waitpid(pid, &status, 0) >= 0 && WIFEXITED(status)) rc = WEXITSTATUS(status);
            }
#endif
            std::filesystem::remove(in_wav, ec);
            if (rc == 0 && std::filesystem::exists(voc_wav, ec) && std::filesystem::exists(bg_wav, ec)) {
                auto v = decode_audio_file_48k_stereo(path_to_utf8(voc_wav));
                auto b = decode_audio_file_48k_stereo(path_to_utf8(bg_wav));
                std::filesystem::remove(voc_wav, ec);
                std::filesystem::remove(bg_wav, ec);
                if (v.size() == original_48k_stereo.size() && b.size() == original_48k_stereo.size()) {
                    VoiceIsolationStems stems;
                    stems.voice = std::move(v);
                    stems.rest = std::move(b);
                    stems.used_external_neural = true;
                    return stems;
                }
            }
            std::filesystem::remove(voc_wav, ec);
            std::filesystem::remove(bg_wav, ec);
        }
    }
    return std::nullopt;
}

} // namespace

StemExportResult export_separated_stems(
    const std::string& src_audio_or_video_path,
    const std::string& out_vocals_wav,
    const std::string& out_bg_wav,
    const std::string& stem_engine
) {
    StemExportResult res;
    res.vocals_wav_path = out_vocals_wav;
    res.bg_wav_path = out_bg_wav;

    if (src_audio_or_video_path.empty() || out_vocals_wav.empty() || out_bg_wav.empty()) {
        res.error = "Invalid source or output path";
        return res;
    }

    const auto pcm = decode_audio_file_48k_stereo(src_audio_or_video_path, 1800.0);
    if (pcm.empty()) {
        res.error = "Failed to decode audio stream from source: " + src_audio_or_video_path;
        return res;
    }

    const std::string eff_engine = normalize_stem_engine(stem_engine);
    VoiceIsolationStems stems;
    if (eff_engine != "dsp") {
        if (auto onnx_stems = try_external_2stem_onnx(pcm)) {
            stems = std::move(*onnx_stems);
            stems.backend_used = "onnx_2stem";
        }
    }
    if (stems.voice.empty() || stems.rest.empty()) {
        VoiceEnhanceOptions opts;
        uint64_t h = 14695981039346656037ULL;
        for (unsigned char c : src_audio_or_video_path) { h ^= c; h *= 1099511628211ULL; }
        h ^= static_cast<uint64_t>(pcm.size()) * 1099511628211ULL;
        std::ostringstream oss;
        oss << "stem_" << std::hex << std::setw(16) << std::setfill('0') << h;
        opts.cache_key = oss.str();
        opts.stem_engine = eff_engine;
        opts.use_disk_cache = true;
        stems = build_voice_isolation_stems_ex(pcm, opts);
    }
    res.used_onnx = (stems.backend_used.find("onnx") != std::string::npos ||
                     stems.backend_used.find("spleeter") != std::string::npos);
    res.engine = stems.backend_used;

    if (stems.voice.empty() || stems.rest.empty()) {
        res.error = "Stem separation produced empty buffers";
        return res;
    }

    if (!write_wav_pcm16_atomic(out_vocals_wav, stems.voice)) {
        res.error = "Failed to write vocals WAV: " + out_vocals_wav;
        return res;
    }
    if (!write_wav_pcm16_atomic(out_bg_wav, stems.rest)) {
        res.error = "Failed to write background WAV: " + out_bg_wav;
        return res;
    }

    res.ok = true;
    res.duration_sec = static_cast<double>(stems.voice.size() / 2) / kMasterRate;
    res.sample_rate = 48000;
    res.channels = 2;
    return res;
}

std::vector<float> process_voice_isolation(const std::vector<float>& original_48k_stereo, double amount_0_100) {
    if (amount_0_100 <= 0.5 || original_48k_stereo.empty()) return original_48k_stereo;
    const auto stems = build_voice_isolation_stems(original_48k_stereo);
    return mix_voice_isolation_stems(stems, amount_0_100);
}

// ============================================================================
// Wave 5: 8 Pure C++20 Voice FX Presets + One-Click Clean + Pitch Shifter
// ============================================================================

bool is_voice_fx_active(const VoiceFxConfig& cfg) {
    if (cfg.one_click_clean) return true;
    if (!cfg.enabled) return false;
    if (!cfg.preset.empty() && cfg.preset != "none") return true;
    return std::abs(cfg.pitch_semitones) > 1e-3;
}

std::vector<float> pitch_shift_preserve_duration(
    const std::vector<float>& interleaved_48k_stereo,
    double semitones,
    int sample_rate
) {
    const size_t in_frames = interleaved_48k_stereo.size() / 2;
    const double st = std::clamp(semitones, -24.0, 24.0);
    if (in_frames < 64 || std::abs(st) < 1e-3) {
        return interleaved_48k_stereo;
    }

    const double ratio = std::clamp(std::pow(2.0, st / 12.0), 0.25, 4.0);
    // Stretch by `ratio` (WSOLA speed = 1 / ratio), then resample back to exact `in_frames`.
    const std::vector<float> stretched = time_stretch_wsola(interleaved_48k_stereo, 1.0 / ratio, sample_rate);
    const size_t s_frames = stretched.size() / 2;
    if (s_frames < 4) return interleaved_48k_stereo;

    std::vector<float> out(in_frames * 2, 0.0f);
    const double step = static_cast<double>(s_frames - 1) / static_cast<double>(std::max<size_t>(1, in_frames - 1));
    for (size_t i = 0; i < in_frames; ++i) {
        const double pos = static_cast<double>(i) * step;
        const size_t idx = std::min(s_frames - 2, static_cast<size_t>(pos));
        const float frac = static_cast<float>(pos - static_cast<double>(idx));
        out[i * 2] = stretched[idx * 2] * (1.0f - frac) + stretched[(idx + 1) * 2] * frac;
        out[i * 2 + 1] = stretched[idx * 2 + 1] * (1.0f - frac) + stretched[(idx + 1) * 2 + 1] * frac;
    }
    return out;
}

void apply_voice_fx(std::vector<float>& interleaved_48k_stereo, const VoiceFxConfig& cfg) {
    const size_t total_frames = interleaved_48k_stereo.size() / 2;
    if (total_frames == 0 || !is_voice_fx_active(cfg)) return;

    // 1. One-click clean: 80Hz HPF de-plosive + adaptive spectral denoise + clarity EQ + -14 LUFS / -1.0 dBTP
    if (cfg.one_click_clean) {
        BiquadD hp1_l = BiquadD::highpass(80.0, 0.7071);
        BiquadD hp2_l = BiquadD::highpass(80.0, 0.7071);
        BiquadD hp1_r = BiquadD::highpass(80.0, 0.7071);
        BiquadD hp2_r = BiquadD::highpass(80.0, 0.7071);
        for (size_t i = 0; i < total_frames; ++i) {
            interleaved_48k_stereo[i * 2] = static_cast<float>(hp2_l.run(hp1_l.run(interleaved_48k_stereo[i * 2])));
            interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(hp2_r.run(hp1_r.run(interleaved_48k_stereo[i * 2 + 1])));
        }

        if (total_frames >= 128) {
            const auto pre_lu = measure_loudness_bs1770(interleaved_48k_stereo.data(), total_frames);
            std::vector<float> denoised = native_spectral_voice_isolation(interleaved_48k_stereo);
            if (pre_lu.valid) {
                const auto den_lu = measure_loudness_bs1770(denoised.data(), total_frames);
                if (den_lu.valid) {
                    const float mg = static_cast<float>(std::pow(10.0, std::clamp(pre_lu.lufs - den_lu.lufs, -12.0, 12.0) / 20.0));
                    for (float& s : denoised) s *= mg;
                }
            }
            interleaved_48k_stereo = std::move(denoised);
        }

        std::array<BiquadD, 3> eq_l = {
            BiquadD::peaking(250.0, 1.0, -2.0),
            BiquadD::peaking(3200.0, 1.2, 3.5),
            BiquadD::highshelf(8000.0, 0.85, 2.0)
        };
        std::array<BiquadD, 3> eq_r = eq_l;
        for (size_t i = 0; i < total_frames; ++i) {
            double l = interleaved_48k_stereo[i * 2];
            double r = interleaved_48k_stereo[i * 2 + 1];
            for (size_t b = 0; b < eq_l.size(); ++b) {
                l = eq_l[b].run(l);
                r = eq_r[b].run(r);
            }
            interleaved_48k_stereo[i * 2] = static_cast<float>(l);
            interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(r);
        }

        const auto norm_res = normalize_loudness_lufs(interleaved_48k_stereo, -14.0, -1.0);
        if (!norm_res.valid) {
            apply_true_peak_limiter_inplace(interleaved_48k_stereo, -1.0);
        }
    }

    if (!cfg.enabled) return;

    std::string preset;
    preset.reserve(cfg.preset.size());
    for (unsigned char ch : cfg.preset) {
        preset.push_back(static_cast<char>(std::tolower(ch)));
    }
    if (preset.empty()) preset = "none";

    const double intensity = std::clamp(cfg.intensity, 0.0, 2.0);
    const float wet = static_cast<float>(std::clamp(intensity, 0.0, 1.0));
    const double drive = std::max(0.25, intensity);
    if (intensity <= 1e-4 && std::abs(cfg.pitch_semitones) <= 1e-3) return;

    const std::vector<float> dry = interleaved_48k_stereo;

    auto blend_dry_wet = [&](float wet_mix) {
        const float w = std::clamp(wet_mix, 0.0f, 1.0f);
        const float d = 1.0f - w;
        for (size_t i = 0; i < interleaved_48k_stereo.size(); ++i) {
            interleaved_48k_stereo[i] = dry[i] * d + interleaved_48k_stereo[i] * w;
        }
    };

    if (preset == "chipmunk") {
        const double base_st = (std::abs(cfg.pitch_semitones) > 1e-3) ? cfg.pitch_semitones : 7.0;
        const double eff_st = std::clamp(base_st * std::clamp(intensity, 0.15, 1.6), -24.0, 24.0);
        interleaved_48k_stereo = pitch_shift_preserve_duration(interleaved_48k_stereo, eff_st, 48000);
        BiquadD hp_l = BiquadD::highpass(220.0, 0.7071);
        BiquadD hp_r = BiquadD::highpass(220.0, 0.7071);
        BiquadD pk_l = BiquadD::peaking(2800.0, 1.1, 3.0 * std::min(1.5, intensity));
        BiquadD pk_r = pk_l;
        for (size_t i = 0; i < total_frames; ++i) {
            interleaved_48k_stereo[i * 2] = static_cast<float>(pk_l.run(hp_l.run(interleaved_48k_stereo[i * 2])));
            interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(pk_r.run(hp_r.run(interleaved_48k_stereo[i * 2 + 1])));
        }
    } else if (preset == "deep") {
        const double base_st = (std::abs(cfg.pitch_semitones) > 1e-3) ? cfg.pitch_semitones : -5.0;
        const double eff_st = std::clamp(base_st * std::clamp(intensity, 0.15, 1.6), -24.0, 24.0);
        interleaved_48k_stereo = pitch_shift_preserve_duration(interleaved_48k_stereo, eff_st, 48000);
        BiquadD ls_l = BiquadD::lowshelf(140.0, 0.8, 5.5 * std::min(1.5, intensity));
        BiquadD ls_r = ls_l;
        BiquadD lp_l = BiquadD::lowpass(4800.0, 0.7071);
        BiquadD lp_r = lp_l;
        for (size_t i = 0; i < total_frames; ++i) {
            interleaved_48k_stereo[i * 2] = static_cast<float>(lp_l.run(ls_l.run(interleaved_48k_stereo[i * 2])));
            interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(lp_r.run(ls_r.run(interleaved_48k_stereo[i * 2 + 1])));
        }
    } else {
        if (std::abs(cfg.pitch_semitones) > 1e-3) {
            interleaved_48k_stereo = pitch_shift_preserve_duration(interleaved_48k_stereo, cfg.pitch_semitones, 48000);
        }

        if (preset == "robot") {
            constexpr size_t d1 = 200, d2 = 353, d3 = 563;
            std::vector<double> c1_l(d1, 0.0), c2_l(d2, 0.0), c3_l(d3, 0.0);
            std::vector<double> c1_r(d1, 0.0), c2_r(d2, 0.0), c3_r(d3, 0.0);
            size_t p1 = 0, p2 = 0, p3 = 0;
            BiquadD mid_l = BiquadD::peaking(1150.0, 0.8, 4.0);
            BiquadD mid_r = mid_l;
            const double fb = 0.58;
            for (size_t i = 0; i < total_frames; ++i) {
                const double t = static_cast<double>(i) / kMasterRate;
                const double mod = 0.65 * std::sin(2.0 * kPiD * 34.0 * t) + 0.35 * std::sin(2.0 * kPiD * 68.0 * t);
                const double xl = interleaved_48k_stereo[i * 2] * (0.45 + 0.55 * mod);
                const double xr = interleaved_48k_stereo[i * 2 + 1] * (0.45 + 0.55 * mod);

                const double y1l = c1_l[p1]; c1_l[p1] = xl + y1l * fb;
                const double y2l = c2_l[p2]; c2_l[p2] = xl + y2l * fb;
                const double y3l = c3_l[p3]; c3_l[p3] = xl + y3l * fb;

                const double y1r = c1_r[p1]; c1_r[p1] = xr + y1r * fb;
                const double y2r = c2_r[p2]; c2_r[p2] = xr + y2r * fb;
                const double y3r = c3_r[p3]; c3_r[p3] = xr + y3r * fb;

                if (++p1 == d1) p1 = 0;
                if (++p2 == d2) p2 = 0;
                if (++p3 == d3) p3 = 0;

                const double out_l = mid_l.run(xl * 0.55 + (y1l + y2l + y3l) * 0.25);
                const double out_r = mid_r.run(xr * 0.55 + (y1r + y2r + y3r) * 0.25);
                interleaved_48k_stereo[i * 2] = static_cast<float>(out_l);
                interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(out_r);
            }
            blend_dry_wet(wet);
        } else if (preset == "telephone") {
            BiquadD hp1_l = BiquadD::highpass(300.0, 0.7071), hp2_l = BiquadD::highpass(300.0, 0.7071);
            BiquadD lp1_l = BiquadD::lowpass(3400.0, 0.7071), lp2_l = BiquadD::lowpass(3400.0, 0.7071);
            BiquadD pk_l = BiquadD::peaking(1600.0, 1.0, 3.5);
            BiquadD hp1_r = hp1_l, hp2_r = hp2_l, lp1_r = lp1_l, lp2_r = lp2_l, pk_r = pk_l;
            const double drv = 2.2 * drive;
            const double norm = 1.0 / std::tanh(drv);
            for (size_t i = 0; i < total_frames; ++i) {
                double l = pk_l.run(lp2_l.run(lp1_l.run(hp2_l.run(hp1_l.run(interleaved_48k_stereo[i * 2])))));
                double r = pk_r.run(lp2_r.run(lp1_r.run(hp2_r.run(hp1_r.run(interleaved_48k_stereo[i * 2 + 1])))));
                l = std::tanh(l * drv) * norm;
                r = std::tanh(r * drv) * norm;
                interleaved_48k_stereo[i * 2] = static_cast<float>(l);
                interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(r);
            }
            blend_dry_wet(wet);
        } else if (preset == "radio") {
            BiquadD hp1_l = BiquadD::highpass(500.0, 0.7071), lp1_l = BiquadD::lowpass(2800.0, 0.7071);
            BiquadD hp1_r = hp1_l, lp1_r = lp1_l;
            BiquadD n_hp = BiquadD::highpass(700.0, 0.7071), n_lp = BiquadD::lowpass(2600.0, 0.7071);
            const double atk = std::exp(-1.0 / (0.003 * kMasterRate));
            const double rel = std::exp(-1.0 / (0.060 * kMasterRate));
            double env = 1e-6;
            uint32_t rng = 0x13579BDFu;
            const float noise_amp = static_cast<float>(0.010 * std::min(1.5, drive));
            for (size_t i = 0; i < total_frames; ++i) {
                double l = lp1_l.run(hp1_l.run(interleaved_48k_stereo[i * 2]));
                double r = lp1_r.run(hp1_r.run(interleaved_48k_stereo[i * 2 + 1]));
                const double det = std::max(std::abs(l), std::abs(r));
                env = (det > env) ? (det + (env - det) * atk) : (det + (env - det) * rel);
                const double env_db = 20.0 * std::log10(env + 1e-9);
                double comp_db = 0.0;
                if (env_db > -22.0) comp_db = -(env_db + 22.0) * 0.75; // 4:1 compression
                const double g = std::pow(10.0, (comp_db + 4.5) / 20.0);

                rng = rng * 1664525u + 1013904223u;
                const double wn = (static_cast<double>(rng >> 8) / 8388608.0) - 1.0;
                const float hiss = static_cast<float>(n_lp.run(n_hp.run(wn))) * noise_amp;

                interleaved_48k_stereo[i * 2] = static_cast<float>(std::tanh(l * g * 1.15) + hiss);
                interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(std::tanh(r * g * 1.15) + hiss);
            }
            blend_dry_wet(wet);
        } else if (preset == "megaphone") {
            BiquadD hp_l = BiquadD::highpass(550.0, 0.8), lp_l = BiquadD::lowpass(2800.0, 0.8);
            BiquadD pk_l = BiquadD::peaking(1350.0, 0.9, 7.5);
            BiquadD hp_r = hp_l, lp_r = lp_l, pk_r = pk_l;
            const double drv = 2.8 * drive;
            const double norm = 1.0 / std::tanh(drv);
            for (size_t i = 0; i < total_frames; ++i) {
                double l = pk_l.run(lp_l.run(hp_l.run(interleaved_48k_stereo[i * 2])));
                double r = pk_r.run(lp_r.run(hp_r.run(interleaved_48k_stereo[i * 2 + 1])));
                l = std::tanh(l * drv) * norm * 0.92;
                r = std::tanh(r * drv) * norm * 0.92;
                interleaved_48k_stereo[i * 2] = static_cast<float>(l);
                interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(r);
            }
            blend_dry_wet(wet);
        } else if (preset == "echo") {
            constexpr size_t d1 = 12000; // 250ms @ 48kHz
            constexpr size_t d2 = 24000; // 500ms
            constexpr size_t d3 = 36000; // 750ms
            BiquadD lp_l = BiquadD::lowpass(3200.0, 0.7071);
            BiquadD lp_r = lp_l;
            std::vector<float> wet_buf(interleaved_48k_stereo.size(), 0.0f);
            for (size_t i = 0; i < total_frames; ++i) {
                double el = 0.0, er = 0.0;
                if (i >= d1) {
                    el += interleaved_48k_stereo[(i - d1) * 2] * 0.48;
                    er += interleaved_48k_stereo[(i - d1) * 2 + 1] * 0.48;
                }
                if (i >= d2) {
                    // Subtle stereo ping-pong cross-feed on later taps
                    el += (interleaved_48k_stereo[(i - d2) * 2] * 0.85 + interleaved_48k_stereo[(i - d2) * 2 + 1] * 0.15) * 0.26;
                    er += (interleaved_48k_stereo[(i - d2) * 2 + 1] * 0.85 + interleaved_48k_stereo[(i - d2) * 2] * 0.15) * 0.26;
                }
                if (i >= d3) {
                    el += interleaved_48k_stereo[(i - d3) * 2] * 0.14;
                    er += interleaved_48k_stereo[(i - d3) * 2 + 1] * 0.14;
                }
                wet_buf[i * 2] = static_cast<float>(lp_l.run(el));
                wet_buf[i * 2 + 1] = static_cast<float>(lp_r.run(er));
            }
            const float mix_g = static_cast<float>(std::clamp(intensity * 0.85, 0.0, 1.4));
            for (size_t i = 0; i < interleaved_48k_stereo.size(); ++i) {
                interleaved_48k_stereo[i] = dry[i] + wet_buf[i] * mix_g;
            }
        } else if (preset == "cathedral") {
            // Schroeder reverberator: 25ms pre-delay + 4 damped parallel comb filters + 2 series all-pass diffusers.
            constexpr size_t kPreDelay = 1200; // 25ms
            static constexpr size_t kCombDelaysL[4] = {1426, 1781, 1973, 2098};
            static constexpr size_t kCombDelaysR[4] = {1449, 1804, 1996, 2121};
            static constexpr size_t kApDelaysL[2] = {240, 82};
            static constexpr size_t kApDelaysR[2] = {251, 91};

            struct CombState {
                std::vector<double> buf;
                size_t idx = 0;
                double lp = 0.0;
                double run(double x, double fb, double damp) {
                    const double out = buf[idx];
                    lp = out * (1.0 - damp) + lp * damp;
                    buf[idx] = x + lp * fb;
                    if (++idx == buf.size()) idx = 0;
                    return out;
                }
            };
            struct AllpassState {
                std::vector<double> buf;
                size_t idx = 0;
                double run(double x, double g) {
                    const double b = buf[idx];
                    const double y = -x + b;
                    buf[idx] = x + b * g;
                    if (++idx == buf.size()) idx = 0;
                    return y;
                }
            };

            std::vector<double> pre_l(kPreDelay, 0.0), pre_r(kPreDelay, 0.0);
            size_t pre_idx = 0;
            std::array<CombState, 4> combs_l, combs_r;
            for (size_t k = 0; k < 4; ++k) {
                combs_l[k].buf.assign(kCombDelaysL[k], 0.0);
                combs_r[k].buf.assign(kCombDelaysR[k], 0.0);
            }
            std::array<AllpassState, 2> aps_l, aps_r;
            for (size_t k = 0; k < 2; ++k) {
                aps_l[k].buf.assign(kApDelaysL[k], 0.0);
                aps_r[k].buf.assign(kApDelaysR[k], 0.0);
            }

            const double fb = 0.84;
            const double damp = 0.35;
            const float rev_mix = static_cast<float>(std::clamp(intensity * 0.55, 0.0, 1.0));
            const float dry_mix = 1.0f - rev_mix * 0.35f;

            for (size_t i = 0; i < total_frames; ++i) {
                const double in_l = interleaved_48k_stereo[i * 2];
                const double in_r = interleaved_48k_stereo[i * 2 + 1];
                const double dl = pre_l[pre_idx];
                const double dr = pre_r[pre_idx];
                pre_l[pre_idx] = in_l * 0.7 + in_r * 0.3;
                pre_r[pre_idx] = in_r * 0.7 + in_l * 0.3;
                if (++pre_idx == kPreDelay) pre_idx = 0;

                double sum_l = 0.0, sum_r = 0.0;
                for (size_t k = 0; k < 4; ++k) {
                    sum_l += combs_l[k].run(dl * 0.25, fb, damp);
                    sum_r += combs_r[k].run(dr * 0.25, fb, damp);
                }
                sum_l = aps_l[1].run(aps_l[0].run(sum_l, 0.70), 0.70);
                sum_r = aps_r[1].run(aps_r[0].run(sum_r, 0.70), 0.70);

                interleaved_48k_stereo[i * 2] = static_cast<float>(in_l * dry_mix + sum_l * rev_mix);
                interleaved_48k_stereo[i * 2 + 1] = static_cast<float>(in_r * dry_mix + sum_r * rev_mix);
            }
        }
    }

    apply_true_peak_limiter_inplace(interleaved_48k_stereo, -1.0);
}

// ============================================================================
// Pure C++20 Stereo-Coherent WSOLA Pitch-Preserving Time-Stretcher
// ============================================================================

std::vector<float> time_stretch_wsola(
    const std::vector<float>& interleaved_48k_stereo,
    double speed,
    int sample_rate
) {
    const double clamped_speed = std::clamp(speed, 0.25, 4.0);
    const size_t in_frames = interleaved_48k_stereo.size() / 2;
    if (in_frames == 0 || std::abs(clamped_speed - 1.0) < 1e-4) {
        return interleaved_48k_stereo;
    }

    // Window ~42.7ms @ 48kHz (even, power-of-2-friendly), Hs = W/2 guarantees exact Hann COLA == 1.0.
    const size_t W = std::max<size_t>(512, static_cast<size_t>(std::lround(sample_rate * 0.0426667)) & ~static_cast<size_t>(1));
    const size_t Hs = W / 2;
    const size_t delta = std::max<size_t>(128, static_cast<size_t>(std::lround(sample_rate * 0.0085)));
    if (in_frames < W + Hs) {
        return interleaved_48k_stereo;
    }

    const size_t out_frames = std::max<size_t>(1, static_cast<size_t>(std::lround(static_cast<double>(in_frames) / clamped_speed)));
    std::vector<float> win(W);
    for (size_t i = 0; i < W; ++i) {
        win[i] = static_cast<float>(0.5 - 0.5 * std::cos(2.0 * kPiD * static_cast<double>(i) / static_cast<double>(W)));
    }

    std::vector<float> out((out_frames + W) * 2, 0.0f);
    std::vector<float> weight(out_frames + W, 0.0f);

    const double ha_step = static_cast<double>(Hs) * clamped_speed;
    size_t prev_src = 0;

    // Seed first frame directly at origin.
    for (size_t i = 0; i < W && i < in_frames; ++i) {
        const float w = win[i];
        out[i * 2] += interleaved_48k_stereo[i * 2] * w;
        out[i * 2 + 1] += interleaved_48k_stereo[i * 2 + 1] * w;
        weight[i] += w;
    }

    const size_t num_hops = (out_frames + Hs - 1) / Hs;
    const size_t max_valid_start = in_frames - W;

    auto corr_score = [&](size_t nat, size_t cand, size_t stride) -> double {
        double dot = 0.0, e_nat = 1e-12, e_cand = 1e-12;
        for (size_t i = 0; i < Hs; i += stride) {
            const double nl = interleaved_48k_stereo[(nat + i) * 2];
            const double nr = interleaved_48k_stereo[(nat + i) * 2 + 1];
            const double cl = interleaved_48k_stereo[(cand + i) * 2];
            const double cr = interleaved_48k_stereo[(cand + i) * 2 + 1];
            dot += nl * cl + nr * cr;
            e_nat += nl * nl + nr * nr;
            e_cand += cl * cl + cr * cr;
        }
        return dot / std::sqrt(e_nat * e_cand);
    };

    for (size_t k = 1; k <= num_hops; ++k) {
        const size_t out_pos = k * Hs;
        if (out_pos >= out_frames) break;

        const size_t target = std::min(max_valid_start, static_cast<size_t>(std::lround(static_cast<double>(k) * ha_step)));
        const size_t natural_pos = std::min(max_valid_start, prev_src + Hs);

        const size_t lo = (target > delta) ? (target - delta) : 0;
        const size_t hi = std::min(max_valid_start, target + delta);

        size_t best_src = target;
        if (hi > lo && natural_pos + Hs <= in_frames) {
            // Coarse-to-fine stereo-coherent normalized cross-correlation search.
            double best_s = -2.0;
            size_t coarse_best = target;
            for (size_t cand = lo; cand <= hi; cand += 4) {
                const double sc = corr_score(natural_pos, cand, 4);
                if (sc > best_s) {
                    best_s = sc;
                    coarse_best = cand;
                }
            }
            const size_t rlo = (coarse_best > lo + 4) ? (coarse_best - 4) : lo;
            const size_t rhi = std::min(hi, coarse_best + 4);
            best_s = -2.0;
            best_src = coarse_best;
            for (size_t cand = rlo; cand <= rhi; ++cand) {
                const double sc = corr_score(natural_pos, cand, 2);
                if (sc > best_s) {
                    best_s = sc;
                    best_src = cand;
                }
            }
        }

        for (size_t i = 0; i < W; ++i) {
            const float w = win[i];
            out[(out_pos + i) * 2] += interleaved_48k_stereo[(best_src + i) * 2] * w;
            out[(out_pos + i) * 2 + 1] += interleaved_48k_stereo[(best_src + i) * 2 + 1] * w;
            weight[out_pos + i] += w;
        }
        prev_src = best_src;
    }

    std::vector<float> res(out_frames * 2, 0.0f);
    for (size_t i = 0; i < out_frames; ++i) {
        const float inv = (weight[i] > 1e-4f) ? (1.0f / weight[i]) : 1.0f;
        res[i * 2] = std::clamp(out[i * 2] * inv, -1.0f, 1.0f);
        res[i * 2 + 1] = std::clamp(out[i * 2 + 1] * inv, -1.0f, 1.0f);
    }
    return res;
}

} // namespace directcut
