// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <string>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

enum class ProxyState {
    None,
    Building,
    Ready,
    Failed
};

struct ProxyStatus {
    std::string asset_path;
    std::string proxy_path;
    std::string stamp_key;
    ProxyState state = ProxyState::None;
    double progress = 0.0;
    uint32_t proxy_width = 0;
    uint32_t proxy_height = 0;
    uint64_t file_bytes = 0;
    std::string error;
};

struct ProxyBuildOptions {
    uint32_t max_long_edge = 960;
    double scale_factor = 0.25;
    bool force_rebuild = false;
    bool low_priority = true;
    std::atomic<bool>* cancel_flag = nullptr;
    std::function<void(double progress)> on_progress;
};

/// Returns `<media_cache_root>/proxies` (auto-created).
std::string proxy_cache_dir();

/// Deterministic `.proxy.mp4` cache path under `proxy_cache_dir()`, keyed by `media_file_stamp_key()`.
std::string proxy_path_for(const std::string& asset_path);

/// Synchronously transcodes `asset_path` in the background/low-priority into a 1/4-scaled
/// (max long edge <= 960px), All-Intra (gop_size = 1) lightweight `.proxy.mp4` for instant 4K scrub.
ProxyStatus build_proxy(const std::string& asset_path, const ProxyBuildOptions& opts = {});

/// Queues low-priority asynchronous proxy generation for all video assets in `project`.
/// Returns the number of new proxy build tasks queued (existing valid proxies are skipped unless `force_rebuild`).
size_t build_project_proxies_async(const Project& project, const ProxyBuildOptions& opts = {});

/// Returns current proxy status (active build job or verified on-disk `.proxy.mp4`).
ProxyStatus get_proxy_status(const std::string& asset_path);

/// Resolves the on-disk proxy path when `project_proxy_enabled` is true and a valid `.proxy.mp4` exists;
/// returns empty string otherwise so callers cleanly fall back to the original asset path.
std::string try_resolve_proxy_path(const std::string& asset_path, bool project_proxy_enabled);

/// Waits up to `timeout_ms` for background async proxy builds to become idle.
bool wait_proxies_idle(int timeout_ms = 5000);

/// Deletes cached `.proxy.mp4` file(s). If `asset_path` is empty, purges all proxy files in `proxy_cache_dir()`.
/// Returns the number of files removed.
size_t purge_proxies(const std::string& asset_path = "");

} // namespace directcut
