// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <atomic>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

#include "directstudio/studio_types.hpp"
#include "directstudio/tela_runtime.hpp"

namespace directstudio {

struct AiProviderConfig {
    std::string id;
    std::string name;
    /// "tela_remote" | "openai_compatible" | "ollama_local" | "rest_video_async"
    std::string kind = "openai_compatible";
    std::string base_url;
    /// Secret stored strictly in local providers.json (never serialized into .dcut/.room/.dstudio).
    std::string api_key;
    std::string default_image_model;
    std::string default_video_model;
    std::string default_vlm_model;
    std::string default_tts_model;
    /// Optional capability flags: "image" | "video" | "vlm" | "tts"
    std::vector<std::string> capabilities;
    bool enabled = true;
    std::string notes;
};

struct ProviderRoutingConfig {
    std::string image_provider_id;
    std::string video_provider_id;
    std::string vlm_provider_id;
    std::string tts_provider_id;
    bool prefer_local = true;
};

struct ProvidersStore {
    int version = 1;
    std::vector<AiProviderConfig> providers;
    ProviderRoutingConfig routing;
};

struct ProviderCallResult {
    bool ok = false;
    bool attempted = false;
    std::string provider_id;
    std::string provider_kind;
    std::string model_used;
    std::string output_path;
    std::string text;
    double wall_sec = 0.0;
    std::string error;
};

/// Resolves `%APPDATA%\DirectCut\engines\providers.json` (overridable via `DIRECTCUT_PROVIDERS_CONFIG_PATH`).
std::string resolve_providers_config_path();

/// Validates that URL uses strictly `http://` or `https://`.
bool is_safe_http_url(const std::string& url);

/// Masks API key for safe MCP/UI output (e.g. "****ab12").
std::string mask_api_key(const std::string& key);

nlohmann::json to_masked_json(const AiProviderConfig& cfg);
nlohmann::json to_json(const ProviderRoutingConfig& r);
nlohmann::json to_masked_json(const ProvidersStore& store);

ProvidersStore load_providers_store(std::string* err_out = nullptr);
bool save_providers_store(const ProvidersStore& store, std::string* err_out = nullptr);

std::optional<AiProviderConfig> find_provider_by_id(const ProvidersStore& store, const std::string& id);
std::optional<AiProviderConfig> upsert_provider_config(
    const nlohmann::json& raw_provider,
    std::string* err_out = nullptr);
bool delete_provider_config(const std::string& id, std::string* err_out = nullptr);
bool update_provider_routing(const nlohmann::json& raw_routing, std::string* err_out = nullptr);

/// Picks an enabled provider for the given capability ("image" | "video" | "vlm" | "tts").
/// If `explicit_provider_id` is provided, uses that one directly.
std::optional<AiProviderConfig> resolve_active_provider(
    const std::string& capability,
    const std::string& explicit_provider_id = {});

/// Returns true when the given Studio MCP tool can be satisfied by a configured remote/BYOK provider
/// even when local `tela.exe` is not installed.
bool can_satisfy_tool_via_remote_provider(const std::string& tool_name, const nlohmann::json& args = {});

/// Probes reachability of a configured provider (`GET /models` or `/api/tags`).
nlohmann::json test_provider_connection(
    const std::string& provider_id,
    int timeout_ms = 5000);

/// Calls OpenAI-compatible or remote Tela image generation endpoint and writes bytes to `output_path`.
ProviderCallResult render_image_via_provider(
    const StudioShot& shot,
    const std::string& output_path,
    const std::string& explicit_provider_id = {},
    int timeout_ms = 90000);

/// Calls `tela_remote` or `rest_video_async` video generation endpoint and writes video bytes to `output_path`.
ProviderCallResult render_video_via_provider(
    const StudioShot& shot,
    QualityTier tier,
    const std::vector<StudioAsset>& assets,
    const std::string& compiled_prompt,
    const std::string& output_path,
    const std::string& explicit_provider_id = {},
    int timeout_ms = 180000,
    const std::atomic<bool>* cancel_flag = nullptr);

/// Calls OpenAI-compatible TTS endpoint (`/v1/audio/speech`) and writes audio bytes to `output_path`.
ProviderCallResult synthesize_tts_via_provider(
    const std::string& text,
    const std::string& voice,
    double speed,
    const std::string& output_path,
    const std::string& explicit_provider_id = {},
    int timeout_ms = 60000);

/// Calls Ollama (`/api/chat`) or OpenAI-compatible VLM (`/v1/chat/completions`), optionally attaching image files as base64 data URIs.
ProviderCallResult chat_vlm_via_provider(
    const std::string& system_prompt,
    const std::string& user_prompt,
    const std::vector<std::string>& image_paths,
    const std::string& explicit_provider_id = {},
    int timeout_ms = 60000);

} // namespace directstudio
