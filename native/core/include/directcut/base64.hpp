// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace directcut {

inline std::string base64_encode_bytes(const uint8_t* data, size_t len) {
    if (!data || len == 0) return {};
    static constexpr char kTab[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        const uint32_t v0 = data[i];
        const uint32_t v1 = (i + 1 < len) ? data[i + 1] : 0u;
        const uint32_t v2 = (i + 2 < len) ? data[i + 2] : 0u;
        const uint32_t triple = (v0 << 16) | (v1 << 8) | v2;
        out.push_back(kTab[(triple >> 18) & 0x3F]);
        out.push_back(kTab[(triple >> 12) & 0x3F]);
        out.push_back((i + 1 < len) ? kTab[(triple >> 6) & 0x3F] : '=');
        out.push_back((i + 2 < len) ? kTab[triple & 0x3F] : '=');
    }
    return out;
}

inline std::string base64_encode_bytes(const std::vector<uint8_t>& bytes) {
    return base64_encode_bytes(bytes.data(), bytes.size());
}

inline std::string base64_encode_bytes(std::string_view raw) {
    return base64_encode_bytes(reinterpret_cast<const uint8_t*>(raw.data()), raw.size());
}

inline std::vector<uint8_t> base64_decode_bytes(std::string_view text) {
    static const std::array<int, 256> kDec = []() {
        std::array<int, 256> t{};
        t.fill(-1);
        constexpr const char* kChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        for (int i = 0; i < 64; ++i) t[static_cast<unsigned char>(kChars[i])] = i;
        return t;
    }();
    std::vector<uint8_t> out;
    out.reserve((text.size() * 3) / 4);
    uint32_t val = 0;
    int valb = -8;
    for (unsigned char c : text) {
        if (c == '=' || c == ' ' || c == '\t' || c == '\r' || c == '\n') {
            if (c == '=') break;
            continue;
        }
        const int d = kDec[c];
        if (d == -1) continue;
        val = (val << 6) + static_cast<uint32_t>(d);
        valb += 6;
        if (valb >= 0) {
            out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
            valb -= 8;
        }
    }
    return out;
}

} // namespace directcut
