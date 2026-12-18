// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace directcut {

struct AudioInputDeviceInfo {
    std::string id;
    std::string name;
    bool is_default = false;
};

struct VoiceoverMeter {
    bool active = false;
    bool paused = false;
    bool recording = false;
    double elapsed_sec = 0.0;
    float rms_db = -96.0f;
    float peak_db = -96.0f;
    bool clipping = false;
    /// Total 48kHz stereo frames written to the output WAV file.
    uint64_t samples_written = 0;
    std::string output_path;
};

/// Real-time 48kHz stereo 16-bit PCM WAV voiceover recorder backed by miniaudio capture,
/// with periodic (~1s) atomic WAV header flushing and deterministic headless synthetic_test_mode.
class VoiceoverRecorder {
public:
    static constexpr uint32_t kSampleRate = 48000;
    static constexpr uint16_t kChannels = 2;

    VoiceoverRecorder();
    ~VoiceoverRecorder();

    VoiceoverRecorder(const VoiceoverRecorder&) = delete;
    VoiceoverRecorder& operator=(const VoiceoverRecorder&) = delete;

    static std::vector<AudioInputDeviceInfo> enumerate_input_devices();
    std::vector<AudioInputDeviceInfo> list_input_devices() const;

    bool start(
        const std::string& out_wav_path,
        const std::string& device_id_or_name = "",
        bool synthetic_test_mode = false
    );
    bool pause();
    bool resume();
    VoiceoverMeter stop();

    VoiceoverMeter get_meter() const;
    std::string last_error() const;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

} // namespace directcut
