// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include "directcut/str_util.hpp"

#include <algorithm>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#else
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
#endif

namespace directcut {

#ifdef _WIN32
using LoopbackSock = SOCKET;
inline constexpr LoopbackSock kInvalidLoopbackSock = INVALID_SOCKET;
inline void close_loopback_sock(LoopbackSock s) {
    if (s != INVALID_SOCKET) closesocket(s);
}
inline void set_loopback_sock_timeouts(LoopbackSock s, int recv_ms, int send_ms) {
    const DWORD r = static_cast<DWORD>(std::max(1000, recv_ms));
    const DWORD w = static_cast<DWORD>(std::max(1000, send_ms));
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&r), sizeof(r));
    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&w), sizeof(w));
}
inline void ensure_loopback_wsa() {
    static const bool ok = []() {
        WSADATA wsa{};
        return WSAStartup(MAKEWORD(2, 2), &wsa) == 0;
    }();
    (void)ok;
}
#else
using LoopbackSock = int;
inline constexpr LoopbackSock kInvalidLoopbackSock = -1;
inline void close_loopback_sock(LoopbackSock s) {
    if (s >= 0) close(s);
}
inline void set_loopback_sock_timeouts(LoopbackSock s, int recv_ms, int send_ms) {
    timeval r{std::max(1, recv_ms / 1000), (recv_ms % 1000) * 1000};
    timeval w{std::max(1, send_ms / 1000), (send_ms % 1000) * 1000};
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &r, sizeof(r));
    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, &w, sizeof(w));
}
inline void ensure_loopback_wsa() {}
#endif

/** 校验 HTTP Host 头是否指向本机回环（防止 DNS Rebinding 攻击）。 */
inline bool is_loopback_http_host(const std::string& host_header) {
    std::string h = trim_ascii(to_lower_ascii(host_header));
    if (h.empty()) return false;
    if (h.front() == '[') {
        const auto rb = h.find(']');
        if (rb == std::string::npos) return false;
        h = h.substr(0, rb + 1);
    } else {
        const auto colon = h.find(':');
        if (colon != std::string::npos) h = h.substr(0, colon);
    }
    return h == "127.0.0.1" || h == "localhost" || h == "[::1]";
}

/** 校验 HTTP Origin 头是否为空或指向本机回环。 */
inline bool is_loopback_http_origin(const std::string& origin_header) {
    if (origin_header.empty()) return true;
    std::string s = to_lower_ascii(trim_ascii(origin_header));
    const auto scheme = s.find("://");
    if (scheme == std::string::npos) return false;
    s = s.substr(scheme + 3);
    const auto slash = s.find('/');
    if (slash != std::string::npos) s = s.substr(0, slash);
    return is_loopback_http_host(s);
}

inline void send_loopback_all(LoopbackSock fd, const std::string& data) {
    size_t sent = 0;
    while (sent < data.size()) {
        const int n = static_cast<int>(send(fd, data.data() + sent, static_cast<int>(data.size() - sent), 0));
        if (n <= 0) break;
        sent += static_cast<size_t>(n);
    }
}

inline void send_loopback_http(
    LoopbackSock fd,
    const std::string& status,
    const std::string& body = "",
    const std::vector<std::pair<std::string, std::string>>& headers = {}) {
    std::ostringstream oss;
    oss << "HTTP/1.1 " << status << "\r\n"
        << "Content-Length: " << body.size() << "\r\n"
        << "Connection: close\r\n";
    for (const auto& [k, v] : headers) oss << k << ": " << v << "\r\n";
    oss << "\r\n" << body;
    send_loopback_all(fd, oss.str());
}

} // namespace directcut
