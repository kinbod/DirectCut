// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directstudio/studio_mcp_engine.hpp"
#include "directcut/loopback_http.hpp"

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cstring>
#include <iostream>
#include <sstream>
#include <thread>
#include <vector>

namespace directstudio {

namespace {

using SockType = directcut::LoopbackSock;
constexpr SockType kInvalidSock = directcut::kInvalidLoopbackSock;
inline void close_sock(SockType s) { directcut::close_loopback_sock(s); }
inline void set_sock_timeouts(SockType s, int recv_ms, int send_ms) {
    directcut::set_loopback_sock_timeouts(s, recv_ms, send_ms);
}
inline void ensure_wsa() { directcut::ensure_loopback_wsa(); }
inline std::string to_lower_str(std::string s) { return directcut::to_lower_ascii(std::move(s)); }
inline std::string trim_ws(std::string s) { return directcut::trim_ascii(s); }
inline void send_http(
    SockType fd,
    const std::string& status,
    const std::string& body = "",
    const std::vector<std::pair<std::string, std::string>>& headers = {}) {
    directcut::send_loopback_http(fd, status, body, headers);
}

} // namespace

bool StudioMcpHttpServer::is_loopback_host(const std::string& host_header) {
    return directcut::is_loopback_http_host(host_header);
}

bool StudioMcpHttpServer::is_loopback_origin(const std::string& origin_header) {
    return directcut::is_loopback_http_origin(origin_header);
}

StudioMcpHttpServer::StudioMcpHttpServer(StudioMcpEngine& engine) : engine_(engine) {}

StudioMcpHttpServer::~StudioMcpHttpServer() {
    stop();
}

bool StudioMcpHttpServer::start(uint16_t port) {
    if (running_.load()) return true;
    ensure_wsa();

    SockType s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == kInvalidSock) return false;

    int opt = 1;
    setsockopt(s, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(port);

    if (bind(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
        if (port != 0) {
            addr.sin_port = htons(0);
            if (bind(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) != 0) {
                close_sock(s);
                return false;
            }
        } else {
            close_sock(s);
            return false;
        }
    }

    if (listen(s, 16) != 0) {
        close_sock(s);
        return false;
    }

    sockaddr_in bound{};
    socklen_t len = sizeof(bound);
    if (getsockname(s, reinterpret_cast<sockaddr*>(&bound), &len) == 0) {
        port_.store(ntohs(bound.sin_port));
    }

    listen_fd_ = static_cast<intptr_t>(s);
    running_.store(true);
    accept_thread_ = std::thread(&StudioMcpHttpServer::accept_loop, this);
    return true;
}

void StudioMcpHttpServer::stop() {
    if (!running_.exchange(false)) return;
    SockType s = static_cast<SockType>(listen_fd_);
    listen_fd_ = -1;
    close_sock(s);
    if (accept_thread_.joinable()) accept_thread_.join();
    {
        std::unique_lock<std::mutex> lk(workers_mu_);
        workers_cv_.wait_for(lk, std::chrono::seconds(5), [this]() { return active_workers_ == 0; });
    }
    port_.store(0);
}

void StudioMcpHttpServer::accept_loop() {
    constexpr int kMaxConcurrentClients = 16;
    while (running_.load()) {
        SockType s = static_cast<SockType>(listen_fd_);
        if (s == kInvalidSock) break;
        sockaddr_in caddr{};
        socklen_t clen = sizeof(caddr);
        SockType client = accept(s, reinterpret_cast<sockaddr*>(&caddr), &clen);
        if (client == kInvalidSock) {
            if (!running_.load()) break;
            continue;
        }
        {
            std::unique_lock<std::mutex> lk(workers_mu_);
            workers_cv_.wait(lk, [&]() { return !running_.load() || active_workers_ < kMaxConcurrentClients; });
            if (!running_.load()) {
                close_sock(client);
                break;
            }
            ++active_workers_;
        }
        const intptr_t cfd = static_cast<intptr_t>(client);
        std::thread([this, cfd]() {
            try {
                handle_client(cfd);
            } catch (...) {
                close_sock(static_cast<SockType>(cfd));
            }
            {
                std::lock_guard<std::mutex> lk(workers_mu_);
                if (active_workers_ > 0) --active_workers_;
            }
            workers_cv_.notify_all();
        }).detach();
    }
}

void StudioMcpHttpServer::handle_client(intptr_t client_fd) {
    SockType fd = static_cast<SockType>(client_fd);
    set_sock_timeouts(fd, 15000, 300000);
    constexpr size_t kMaxHttpBytes = 32u << 20;

    std::string buf;
    buf.reserve(4096);
    char chunk[4096];
    size_t header_end = std::string::npos;
    size_t content_len = 0;
    bool payload_too_large = false;

    while (true) {
        const int n = static_cast<int>(recv(fd, chunk, sizeof(chunk), 0));
        if (n <= 0) break;
        if (buf.size() + static_cast<size_t>(n) > kMaxHttpBytes) {
            payload_too_large = true;
            break;
        }
        buf.append(chunk, static_cast<size_t>(n));
        if (header_end == std::string::npos) {
            header_end = buf.find("\r\n\r\n");
            if (header_end != std::string::npos) {
                std::istringstream hs(buf.substr(0, header_end));
                std::string line;
                std::getline(hs, line);
                while (std::getline(hs, line)) {
                    const auto colon = line.find(':');
                    if (colon == std::string::npos) continue;
                    if (to_lower_str(trim_ws(line.substr(0, colon))) == "content-length") {
                        try { content_len = static_cast<size_t>(std::stoul(trim_ws(line.substr(colon + 1)))); } catch (...) {}
                    }
                }
                if (header_end + 4 + content_len > kMaxHttpBytes) {
                    payload_too_large = true;
                    break;
                }
            }
        }
        if (header_end != std::string::npos && buf.size() >= header_end + 4 + content_len) break;
    }

    if (payload_too_large) {
        send_http(fd, "413 Payload Too Large");
        close_sock(fd);
        return;
    }
    if (header_end == std::string::npos) {
        close_sock(fd);
        return;
    }

    std::istringstream hs(buf.substr(0, header_end));
    std::string req_line;
    std::getline(hs, req_line);
    std::istringstream rs(req_line);
    std::string method, raw_path;
    rs >> method >> raw_path;

    std::string host_hdr, origin_hdr;
    std::string line;
    while (std::getline(hs, line)) {
        const auto colon = line.find(':');
        if (colon == std::string::npos) continue;
        const std::string k = to_lower_str(trim_ws(line.substr(0, colon)));
        const std::string v = trim_ws(line.substr(colon + 1));
        if (k == "host") host_hdr = v;
        else if (k == "origin") origin_hdr = v;
    }

    if (!is_loopback_host(host_hdr) || !is_loopback_origin(origin_hdr)) {
        send_http(
            fd, "403 Forbidden",
            nlohmann::json({{"error", "DNS rebinding guard: loopback Host/Origin required"}}).dump(),
            {{"Content-Type", "application/json"}});
        close_sock(fd);
        return;
    }

    std::vector<std::pair<std::string, std::string>> cors = {
        {"Access-Control-Allow-Origin", origin_hdr.empty() ? "http://127.0.0.1" : origin_hdr},
        {"Access-Control-Allow-Methods", "GET, POST, OPTIONS"},
        {"Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id"}
    };

    const auto qpos = raw_path.find('?');
    const std::string path = (qpos == std::string::npos) ? raw_path : raw_path.substr(0, qpos);

    if (method == "OPTIONS") {
        send_http(fd, "204 No Content", "", cors);
        close_sock(fd);
        return;
    }

    if (method == "GET" && path == "/health") {
        auto h = cors;
        h.push_back({"Content-Type", "application/json"});
        send_http(
            fd, "200 OK",
            nlohmann::json({
                {"status", "ok"},
                {"ok", true},
                {"app", "directstudio"},
                {"version", "1.0.0"},
                {"tools", 44},
                {"port", port_.load()}
            }).dump(),
            h);
        close_sock(fd);
        return;
    }

    if (method == "POST" && path == "/mcp") {
        const std::string req_body = buf.substr(header_end + 4, content_len);
        nlohmann::json req_json;
        try {
            req_json = nlohmann::json::parse(req_body);
        } catch (const std::exception& e) {
            auto h = cors;
            h.push_back({"Content-Type", "application/json"});
            send_http(
                fd, "400 Bad Request",
                nlohmann::json({{"jsonrpc", "2.0"}, {"id", nullptr}, {"error", {{"code", -32700}, {"message", e.what()}}}}).dump(),
                h);
            close_sock(fd);
            return;
        }

        const auto dr = engine_.handle_jsonrpc(req_json);
        if (dr.is_notification) {
            send_http(fd, "202 Accepted", "", cors);
        } else {
            auto h = cors;
            h.push_back({"Content-Type", "application/json; charset=utf-8"});
            send_http(fd, "200 OK", dr.response.dump(), h);
        }
        close_sock(fd);
        return;
    }

    send_http(fd, "404 Not Found", nlohmann::json({{"error", "Not Found"}}).dump(), {{"Content-Type", "application/json"}});
    close_sock(fd);
}

int run_studio_mcp_stdio(StudioMcpEngine& engine) {
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);

    std::string line;
    while (std::getline(std::cin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line.empty()) continue;

        std::string payload;
        bool lsp_framed = false;
        if (to_lower_str(line).rfind("content-length:", 0) == 0) {
            lsp_framed = true;
            size_t len = 0;
            try { len = static_cast<size_t>(std::stoul(trim_ws(line.substr(15)))); } catch (...) { continue; }
            std::string hdr;
            while (std::getline(std::cin, hdr)) {
                if (!hdr.empty() && hdr.back() == '\r') hdr.pop_back();
                if (hdr.empty()) break;
            }
            payload.resize(len);
            std::cin.read(payload.data(), static_cast<std::streamsize>(len));
            if (!std::cin) break;
        } else {
            payload = line;
        }

        try {
            const nlohmann::json req = nlohmann::json::parse(payload);
            const auto dr = engine.handle_jsonrpc(req);
            if (!dr.is_notification) {
                const std::string body = dr.response.dump();
                if (lsp_framed) {
                    std::cout << "Content-Length: " << body.size() << "\r\n\r\n" << body << std::flush;
                } else {
                    std::cout << body << "\n" << std::flush;
                }
            }
        } catch (const std::exception& e) {
            const std::string err = nlohmann::json({
                {"jsonrpc", "2.0"},
                {"id", nullptr},
                {"error", {{"code", -32700}, {"message", e.what()}}}
            }).dump();
            if (lsp_framed) {
                std::cout << "Content-Length: " << err.size() << "\r\n\r\n" << err << std::flush;
            } else {
                std::cout << err << "\n" << std::flush;
            }
        }
    }
    return 0;
}

} // namespace directstudio
