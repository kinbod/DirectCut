// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#define MA_NO_DECODING
#define MA_NO_ENCODING
#define MA_NO_RESOURCE_MANAGER
#define MA_NO_NODE_GRAPH
#include <miniaudio.h>

#include "directcut/voiceover_recorder.hpp"
#include "directcut/room_io.hpp"

#include <algorithm>
#include <atomic>
#include <cctype>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <mutex>
#include <thread>
#include <vector>

namespace directcut {

namespace {

constexpr double kPiV = 3.14159265358979323846;

float amp_to_db(float amp) {
    if (amp <= 1e-5f) return -96.0f;
    return std::max(-96.0f, 20.0f * std::log10(amp));
}

std::string to_lower_ascii(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (unsigned char ch : s) {
        out.push_back(static_cast<char>(std::tolower(ch)));
    }
    return out;
}

void write_u16_le(std::ostream& os, uint16_t v) {
    const uint8_t b[2] = {
        static_cast<uint8_t>(v & 0xFFu),
        static_cast<uint8_t>((v >> 8) & 0xFFu)
    };
    os.write(reinterpret_cast<const char*>(b), 2);
}

void write_u32_le(std::ostream& os, uint32_t v) {
    const uint8_t b[4] = {
        static_cast<uint8_t>(v & 0xFFu),
        static_cast<uint8_t>((v >> 8) & 0xFFu),
        static_cast<uint8_t>((v >> 16) & 0xFFu),
        static_cast<uint8_t>((v >> 24) & 0xFFu)
    };
    os.write(reinterpret_cast<const char*>(b), 4);
}

void write_initial_wav_header(std::ofstream& ofs) {
    ofs.write("RIFF", 4);
    write_u32_le(ofs, 36u); // placeholder riff size
    ofs.write("WAVE", 4);
    ofs.write("fmt ", 4);
    write_u32_le(ofs, 16u);
    write_u16_le(ofs, 1u); // PCM
    write_u16_le(ofs, VoiceoverRecorder::kChannels);
    write_u32_le(ofs, VoiceoverRecorder::kSampleRate);
    write_u32_le(ofs, VoiceoverRecorder::kSampleRate * VoiceoverRecorder::kChannels * 2u);
    write_u16_le(ofs, VoiceoverRecorder::kChannels * 2u);
    write_u16_le(ofs, 16u);
    ofs.write("data", 4);
    write_u32_le(ofs, 0u); // placeholder data size
    ofs.flush();
}

void flush_wav_header_sizes(std::ofstream& ofs, uint64_t frames_written) {
    const uint64_t max_data_bytes = 0xFFFFFFFFULL - 36ULL;
    const uint64_t raw_bytes = frames_written * VoiceoverRecorder::kChannels * sizeof(int16_t);
    const uint32_t data_bytes = static_cast<uint32_t>(std::min(raw_bytes, max_data_bytes));
    const uint32_t riff_size = 36u + data_bytes;

    ofs.flush();
    ofs.seekp(4, std::ios::beg);
    write_u32_le(ofs, riff_size);
    ofs.seekp(40, std::ios::beg);
    write_u32_le(ofs, data_bytes);
    ofs.flush();
    ofs.seekp(0, std::ios::end);
}

} // namespace

struct VoiceoverRecorder::Impl {
    mutable std::mutex state_mu;
    std::string output_path;
    std::string last_error;

    std::atomic<bool> active{false};
    std::atomic<bool> paused{false};
    std::atomic<bool> synthetic_mode{false};
    std::atomic<uint64_t> frames_written{0};
    std::atomic<float> rms_db{-96.0f};
    std::atomic<float> peak_db{-96.0f};
    std::atomic<bool> clipping{false};

    // Audio hardware capture state
    ma_context ma_ctx{};
    bool ma_ctx_ready = false;
    ma_device ma_dev{};
    bool ma_dev_ready = false;
    uint32_t capture_channels = 2;

    // Async disk writer state
    std::mutex queue_mu;
    std::condition_variable queue_cv;
    std::vector<int16_t> pending_s16;
    bool writer_stop = false;
    std::thread writer_thread;
    std::ofstream wav_stream;

    // Headless deterministic synthetic generator thread
    std::atomic<bool> synth_stop{false};
    std::thread synth_thread;

    void push_stereo_float_block(const float* samples, size_t frame_count, uint32_t src_channels) {
        if (!samples || frame_count == 0 || paused.load(std::memory_order_acquire)) {
            if (paused.load(std::memory_order_acquire)) {
                rms_db.store(-96.0f, std::memory_order_relaxed);
                peak_db.store(-96.0f, std::memory_order_relaxed);
                clipping.store(false, std::memory_order_relaxed);
            }
            return;
        }

        float peak = 0.0f;
        double sq_sum = 0.0;
        bool clip = false;
        std::vector<int16_t> block(frame_count * 2u);

        for (size_t i = 0; i < frame_count; ++i) {
            const float l = (src_channels >= 2u) ? samples[i * src_channels] : samples[i];
            const float r = (src_channels >= 2u) ? samples[i * src_channels + 1] : samples[i];
            const float al = std::abs(l);
            const float ar = std::abs(r);
            if (al >= 0.99f || ar >= 0.99f) clip = true;
            if (al > peak) peak = al;
            if (ar > peak) peak = ar;
            sq_sum += 0.5 * (static_cast<double>(l) * l + static_cast<double>(r) * r);

            const float cl = std::clamp(l, -1.0f, 1.0f);
            const float cr = std::clamp(r, -1.0f, 1.0f);
            block[i * 2] = static_cast<int16_t>(std::lround(cl * 32767.0f));
            block[i * 2 + 1] = static_cast<int16_t>(std::lround(cr * 32767.0f));
        }

        const float rms = static_cast<float>(std::sqrt(sq_sum / static_cast<double>(frame_count)));
        rms_db.store(amp_to_db(rms), std::memory_order_relaxed);
        peak_db.store(amp_to_db(peak), std::memory_order_relaxed);
        if (clip) clipping.store(true, std::memory_order_relaxed);

        {
            std::lock_guard<std::mutex> qlk(queue_mu);
            pending_s16.insert(pending_s16.end(), block.begin(), block.end());
        }
        queue_cv.notify_one();
    }

    static void capture_callback(ma_device* dev, void*, const void* input, ma_uint32 frame_count) {
        auto* self = static_cast<Impl*>(dev ? dev->pUserData : nullptr);
        if (!self || !input || frame_count == 0) return;
        self->push_stereo_float_block(static_cast<const float*>(input), frame_count, self->capture_channels);
    }

    void writer_loop() {
        uint64_t total_frames = 0;
        uint64_t last_header_flush_frames = 0;
        auto last_flush_tp = std::chrono::steady_clock::now();
        std::vector<int16_t> local;

        for (;;) {
            local.clear();
            bool should_exit = false;
            {
                std::unique_lock<std::mutex> qlk(queue_mu);
                queue_cv.wait(qlk, [this]() {
                    return writer_stop || !pending_s16.empty();
                });
                if (!pending_s16.empty()) {
                    local.swap(pending_s16);
                }
                should_exit = writer_stop && local.empty();
            }

            if (!local.empty() && wav_stream.is_open()) {
                wav_stream.write(
                    reinterpret_cast<const char*>(local.data()),
                    static_cast<std::streamsize>(local.size() * sizeof(int16_t))
                );
                const uint64_t added_frames = static_cast<uint64_t>(local.size() / 2u);
                total_frames += added_frames;
                frames_written.store(total_frames, std::memory_order_release);

                const auto now = std::chrono::steady_clock::now();
                const auto elapsed_ms = std::chrono::duration_cast<std::chrono::milliseconds>(now - last_flush_tp).count();
                if (total_frames - last_header_flush_frames >= VoiceoverRecorder::kSampleRate || elapsed_ms >= 1000) {
                    flush_wav_header_sizes(wav_stream, total_frames);
                    last_header_flush_frames = total_frames;
                    last_flush_tp = now;
                }
            }

            if (should_exit) {
                break;
            }
        }

        if (wav_stream.is_open()) {
            flush_wav_header_sizes(wav_stream, total_frames);
            wav_stream.close();
        }
    }

    void synth_loop() {
        constexpr size_t kBlockFrames = 960; // 20ms @ 48kHz
        std::vector<float> buf(kBlockFrames * 2u, 0.0f);
        uint64_t sample_idx = 0;
        auto next_tick = std::chrono::steady_clock::now();

        while (!synth_stop.load(std::memory_order_acquire)) {
            next_tick += std::chrono::milliseconds(20);
            if (!paused.load(std::memory_order_acquire)) {
                for (size_t i = 0; i < kBlockFrames; ++i) {
                    const double t = static_cast<double>(sample_idx++) / static_cast<double>(VoiceoverRecorder::kSampleRate);
                    // Speech-like formant + syllable envelope waveform (voiced harmonic train + gentle cadence)
                    const double f0 = 152.0 + 18.0 * std::sin(2.0 * kPiV * 1.4 * t);
                    const double env = 0.12 + 0.28 * std::pow(0.5 + 0.5 * std::sin(2.0 * kPiV * 3.2 * t), 1.4);
                    const double harm = 0.62 * std::sin(2.0 * kPiV * f0 * t)
                                      + 0.26 * std::sin(2.0 * kPiV * (f0 * 2.0) * t)
                                      + 0.12 * std::sin(2.0 * kPiV * (f0 * 3.0) * t);
                    const float vl = static_cast<float>(harm * env);
                    const float vr = static_cast<float>(harm * env * 0.96);
                    buf[i * 2] = vl;
                    buf[i * 2 + 1] = vr;
                }
                push_stereo_float_block(buf.data(), kBlockFrames, 2u);
            } else {
                rms_db.store(-96.0f, std::memory_order_relaxed);
                peak_db.store(-96.0f, std::memory_order_relaxed);
            }
            std::this_thread::sleep_until(next_tick);
        }
    }

    void teardown_unlocked() {
        synth_stop.store(true, std::memory_order_release);
        if (synth_thread.joinable()) {
            synth_thread.join();
        }
        if (ma_dev_ready) {
            ma_device_stop(&ma_dev);
            ma_device_uninit(&ma_dev);
            ma_dev_ready = false;
        }
        if (ma_ctx_ready) {
            ma_context_uninit(&ma_ctx);
            ma_ctx_ready = false;
        }
        {
            std::lock_guard<std::mutex> qlk(queue_mu);
            writer_stop = true;
        }
        queue_cv.notify_all();
        if (writer_thread.joinable()) {
            writer_thread.join();
        }
        if (wav_stream.is_open()) {
            wav_stream.close();
        }
        active.store(false, std::memory_order_release);
        paused.store(false, std::memory_order_release);
    }
};

VoiceoverRecorder::VoiceoverRecorder() : impl_(std::make_unique<Impl>()) {}

VoiceoverRecorder::~VoiceoverRecorder() {
    stop();
}

std::vector<AudioInputDeviceInfo> VoiceoverRecorder::enumerate_input_devices() {
    std::vector<AudioInputDeviceInfo> out;
    ma_context ctx{};
    if (ma_context_init(nullptr, 0, nullptr, &ctx) != MA_SUCCESS) {
        return out;
    }
    ma_device_info* capture_infos = nullptr;
    ma_uint32 capture_count = 0;
    if (ma_context_get_devices(&ctx, nullptr, nullptr, &capture_infos, &capture_count) == MA_SUCCESS && capture_infos) {
        out.reserve(capture_count);
        for (ma_uint32 i = 0; i < capture_count; ++i) {
            AudioInputDeviceInfo info;
            info.id = std::to_string(i);
            info.name = capture_infos[i].name;
            info.is_default = (capture_infos[i].isDefault != 0);
            out.push_back(std::move(info));
        }
    }
    ma_context_uninit(&ctx);
    return out;
}

std::vector<AudioInputDeviceInfo> VoiceoverRecorder::list_input_devices() const {
    return enumerate_input_devices();
}

bool VoiceoverRecorder::start(
    const std::string& out_wav_path,
    const std::string& device_id_or_name,
    bool synthetic_test_mode
) {
    if (out_wav_path.empty()) {
        std::lock_guard<std::mutex> lk(impl_->state_mu);
        impl_->last_error = "Output WAV path is empty";
        return false;
    }

    stop();

    std::lock_guard<std::mutex> lk(impl_->state_mu);
    impl_->last_error.clear();
    impl_->output_path = out_wav_path;
    impl_->frames_written.store(0, std::memory_order_release);
    impl_->rms_db.store(-96.0f, std::memory_order_release);
    impl_->peak_db.store(-96.0f, std::memory_order_release);
    impl_->clipping.store(false, std::memory_order_release);
    impl_->paused.store(false, std::memory_order_release);
    impl_->synthetic_mode.store(synthetic_test_mode, std::memory_order_release);
    {
        std::lock_guard<std::mutex> qlk(impl_->queue_mu);
        impl_->pending_s16.clear();
        impl_->writer_stop = false;
    }

    const std::filesystem::path target = utf8_to_path(out_wav_path);
    std::error_code ec;
    if (!target.parent_path().empty()) {
        std::filesystem::create_directories(target.parent_path(), ec);
    }

    impl_->wav_stream.open(target, std::ios::binary | std::ios::trunc);
    if (!impl_->wav_stream.is_open()) {
        impl_->last_error = "Failed to open output WAV file for writing: " + out_wav_path;
        return false;
    }
    write_initial_wav_header(impl_->wav_stream);

    if (!synthetic_test_mode) {
        if (ma_context_init(nullptr, 0, nullptr, &impl_->ma_ctx) != MA_SUCCESS) {
            impl_->wav_stream.close();
            impl_->last_error = "Failed to initialize miniaudio capture context";
            return false;
        }
        impl_->ma_ctx_ready = true;

        ma_device_info* capture_infos = nullptr;
        ma_uint32 capture_count = 0;
        if (ma_context_get_devices(&impl_->ma_ctx, nullptr, nullptr, &capture_infos, &capture_count) != MA_SUCCESS ||
            capture_count == 0 || !capture_infos) {
            impl_->teardown_unlocked();
            impl_->last_error = "No audio input capture devices available";
            return false;
        }

        const ma_device_id* chosen_id = nullptr;
        if (!device_id_or_name.empty()) {
            const std::string needle = to_lower_ascii(device_id_or_name);
            for (ma_uint32 i = 0; i < capture_count; ++i) {
                if (std::to_string(i) == device_id_or_name ||
                    to_lower_ascii(capture_infos[i].name) == needle ||
                    to_lower_ascii(capture_infos[i].name).find(needle) != std::string::npos) {
                    chosen_id = &capture_infos[i].id;
                    break;
                }
            }
            if (!chosen_id) {
                impl_->teardown_unlocked();
                impl_->last_error = "Requested audio input device not found: " + device_id_or_name;
                return false;
            }
        }

        auto try_open_capture = [&](uint32_t ch) -> bool {
            ma_device_config cfg = ma_device_config_init(ma_device_type_capture);
            cfg.capture.pDeviceID = chosen_id;
            cfg.capture.format = ma_format_f32;
            cfg.capture.channels = ch;
            cfg.sampleRate = kSampleRate;
            cfg.periodSizeInMilliseconds = 10;
            cfg.dataCallback = &Impl::capture_callback;
            cfg.pUserData = impl_.get();
            if (ma_device_init(&impl_->ma_ctx, &cfg, &impl_->ma_dev) != MA_SUCCESS) {
                return false;
            }
            impl_->capture_channels = ch;
            impl_->ma_dev_ready = true;
            return true;
        };

        if (!try_open_capture(2u) && !try_open_capture(1u)) {
            impl_->teardown_unlocked();
            impl_->last_error = "Failed to initialize miniaudio capture device";
            return false;
        }

        impl_->writer_thread = std::thread([this]() { impl_->writer_loop(); });
        if (ma_device_start(&impl_->ma_dev) != MA_SUCCESS) {
            impl_->teardown_unlocked();
            impl_->last_error = "Failed to start miniaudio capture device";
            return false;
        }
    } else {
        impl_->writer_thread = std::thread([this]() { impl_->writer_loop(); });
        impl_->synth_stop.store(false, std::memory_order_release);
        impl_->synth_thread = std::thread([this]() { impl_->synth_loop(); });
    }

    impl_->active.store(true, std::memory_order_release);
    return true;
}

bool VoiceoverRecorder::pause() {
    if (!impl_->active.load(std::memory_order_acquire)) return false;
    impl_->paused.store(true, std::memory_order_release);
    impl_->rms_db.store(-96.0f, std::memory_order_relaxed);
    impl_->peak_db.store(-96.0f, std::memory_order_relaxed);
    return true;
}

bool VoiceoverRecorder::resume() {
    if (!impl_->active.load(std::memory_order_acquire)) return false;
    impl_->paused.store(false, std::memory_order_release);
    return true;
}

VoiceoverMeter VoiceoverRecorder::stop() {
    std::lock_guard<std::mutex> lk(impl_->state_mu);
    impl_->teardown_unlocked();

    VoiceoverMeter m;
    m.active = false;
    m.paused = false;
    m.recording = false;
    m.samples_written = impl_->frames_written.load(std::memory_order_acquire);
    m.elapsed_sec = static_cast<double>(m.samples_written) / static_cast<double>(kSampleRate);
    m.rms_db = impl_->rms_db.load(std::memory_order_relaxed);
    m.peak_db = impl_->peak_db.load(std::memory_order_relaxed);
    m.clipping = impl_->clipping.load(std::memory_order_relaxed);
    m.output_path = impl_->output_path;
    return m;
}

VoiceoverMeter VoiceoverRecorder::get_meter() const {
    VoiceoverMeter m;
    m.active = impl_->active.load(std::memory_order_acquire);
    m.paused = impl_->paused.load(std::memory_order_acquire);
    m.recording = m.active && !m.paused;
    m.samples_written = impl_->frames_written.load(std::memory_order_acquire);
    m.elapsed_sec = static_cast<double>(m.samples_written) / static_cast<double>(kSampleRate);
    m.rms_db = impl_->rms_db.load(std::memory_order_relaxed);
    m.peak_db = impl_->peak_db.load(std::memory_order_relaxed);
    m.clipping = impl_->clipping.load(std::memory_order_relaxed);
    {
        std::lock_guard<std::mutex> lk(impl_->state_mu);
        m.output_path = impl_->output_path;
    }
    return m;
}

std::string VoiceoverRecorder::last_error() const {
    std::lock_guard<std::mutex> lk(impl_->state_mu);
    return impl_->last_error;
}

} // namespace directcut
