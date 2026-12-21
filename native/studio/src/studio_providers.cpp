// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directstudio/studio_providers.hpp"

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <thread>

#include "directcut/base64.hpp"
#include "directcut/room_io.hpp"

namespace fs = std::filesystem;

namespace directstudio {

namespace {

std::string lower_pv(std::string s) {
    for (char& c : s) {
        if (static_cast<unsigned char>(c) < 0x80) {
            c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        }
    }
    return s;
}

std::string trim_pv(const std::string& s) {
    const auto a = s.find_first_not_of(" \t\r\n");
    if (a == std::string::npos) return {};
    const auto b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

std::string strip_trailing_slash(std::string s) {
    s = trim_pv(s);
    while (!s.empty() && s.back() == '/') s.pop_back();
    return s;
}

std::string sanitize_provider_id(const std::string& raw) {
    std::string out;
    for (unsigned char c : raw) {
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' || c == '_') {
            out.push_back(static_cast<char>(std::tolower(c)));
        } else if (c == ' ' || c == '.') {
            if (!out.empty() && out.back() != '-') out.push_back('-');
        }
    }
    while (!out.empty() && (out.back() == '-' || out.back() == '_')) out.pop_back();
    if (out.size() > 64) out.resize(64);
    return out;
}

bool is_valid_provider_kind(const std::string& kind) {
    return kind == "tela_remote" ||
           kind == "openai_compatible" ||
           kind == "ollama_local" ||
           kind == "rest_video_async";
}

bool has_cap(const AiProviderConfig& cfg, const std::string& cap) {
    const std::string c = lower_pv(cap);
    if (!cfg.capabilities.empty()) {
        for (const auto& item : cfg.capabilities) {
            if (lower_pv(item) == c) return true;
        }
        return false;
    }
    if (cfg.kind == "tela_remote") return c == "image" || c == "video";
    if (cfg.kind == "ollama_local") return c == "vlm";
    if (cfg.kind == "rest_video_async") return c == "video";
    if (cfg.kind == "openai_compatible") {
        if (c == "image") return !cfg.default_image_model.empty() || true;
        if (c == "vlm") return !cfg.default_vlm_model.empty() || true;
        if (c == "tts") return !cfg.default_tts_model.empty();
        return false;
    }
    return false;
}

std::map<std::string, std::string> make_auth_headers(const AiProviderConfig& cfg) {
    std::map<std::string, std::string> h;
    if (!cfg.api_key.empty()) {
        h["Authorization"] = "Bearer " + cfg.api_key;
    }
    return h;
}

std::string join_url_path(const std::string& base, const std::string& suffix) {
    std::string b = strip_trailing_slash(base);
    if (suffix.empty()) return b;
    if (suffix.front() == '/') return b + suffix;
    return b + "/" + suffix;
}

std::string read_file_raw_base64(const std::string& path, std::string* out_mime = nullptr) {
    if (path.empty()) return {};
    std::error_code ec;
    const fs::path p = directcut::utf8_to_path(path);
    if (!fs::exists(p, ec) || !fs::is_regular_file(p, ec)) return {};
    std::ifstream ifs(p, std::ios::binary);
    if (!ifs.is_open()) return {};
    std::string bytes((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
    if (bytes.empty()) return {};
    if (out_mime) {
        std::string ext = lower_pv(directcut::path_to_utf8(p.extension()));
        if (ext == ".jpg" || ext == ".jpeg") *out_mime = "image/jpeg";
        else if (ext == ".webp") *out_mime = "image/webp";
        else *out_mime = "image/png";
    }
    return directcut::base64_encode_bytes(std::string_view(bytes));
}

bool write_bytes_atomic(const std::string& path, const std::string& bytes, std::string* err_out = nullptr) {
    if (path.empty() || bytes.empty()) {
        if (err_out) *err_out = "Empty output path or payload bytes";
        return false;
    }
    const fs::path dst = directcut::utf8_to_path(path);
    std::error_code ec;
    if (dst.has_parent_path()) fs::create_directories(dst.parent_path(), ec);
    const fs::path tmp = directcut::utf8_to_path(path + ".tmp_" + directcut::generate_uuid().substr(0, 8));
    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs.is_open()) {
            if (err_out) *err_out = "Cannot open file for writing: " + path;
            return false;
        }
        ofs.write(bytes.data(), static_cast<std::streamsize>(bytes.size()));
        ofs.flush();
        if (!ofs.good()) {
            if (err_out) *err_out = "Failed writing file: " + path;
            return false;
        }
    }
    fs::rename(tmp, dst, ec);
    if (ec) {
        fs::remove(dst, ec);
        ec.clear();
        fs::rename(tmp, dst, ec);
        if (ec) {
            fs::remove(tmp, ec);
            if (err_out) *err_out = "Failed renaming temp file into place: " + path;
            return false;
        }
    }
    return true;
}

std::string get_env_str_pv(const char* name) {
    return directcut::get_env_utf8(name);
}

AiProviderConfig provider_from_json(const nlohmann::json& j) {
    AiProviderConfig c;
    if (!j.is_object()) return c;
    c.id = sanitize_provider_id(j.value("id", ""));
    c.name = trim_pv(j.value("name", c.id));
    c.kind = lower_pv(trim_pv(j.value("kind", "openai_compatible")));
    c.base_url = strip_trailing_slash(j.value("baseUrl", j.value("base_url", "")));
    if (j.contains("apiKey") && j.at("apiKey").is_string()) {
        c.api_key = j.at("apiKey").get<std::string>();
    } else if (j.contains("api_key") && j.at("api_key").is_string()) {
        c.api_key = j.at("api_key").get<std::string>();
    }
    c.default_image_model = trim_pv(j.value("defaultImageModel", j.value("default_image_model", "")));
    c.default_video_model = trim_pv(j.value("defaultVideoModel", j.value("default_video_model", "")));
    c.default_vlm_model = trim_pv(j.value("defaultVlmModel", j.value("default_vlm_model", "")));
    c.default_tts_model = trim_pv(j.value("defaultTtsModel", j.value("default_tts_model", "")));
    if (j.contains("capabilities") && j.at("capabilities").is_array()) {
        for (const auto& item : j.at("capabilities")) {
            if (item.is_string()) c.capabilities.push_back(lower_pv(item.get<std::string>()));
        }
    }
    c.enabled = j.value("enabled", true);
    c.notes = j.value("notes", "");
    return c;
}

nlohmann::json provider_to_storage_json(const AiProviderConfig& c) {
    return {
        {"id", c.id},
        {"name", c.name},
        {"kind", c.kind},
        {"baseUrl", c.base_url},
        {"apiKey", c.api_key},
        {"defaultImageModel", c.default_image_model},
        {"defaultVideoModel", c.default_video_model},
        {"defaultVlmModel", c.default_vlm_model},
        {"defaultTtsModel", c.default_tts_model},
        {"capabilities", c.capabilities},
        {"enabled", c.enabled},
        {"notes", c.notes}
    };
}

} // namespace

std::string resolve_providers_config_path() {
    const std::string env_ov = trim_pv(get_env_str_pv("DIRECTCUT_PROVIDERS_CONFIG_PATH"));
    if (!env_ov.empty()) return env_ov;
#ifdef _WIN32
    const std::string appdata = get_env_str_pv("APPDATA");
    if (!appdata.empty()) {
        return directcut::path_to_utf8(directcut::utf8_to_path(appdata) / "DirectCut" / "engines" / "providers.json");
    }
#endif
    const std::string home = get_env_str_pv("HOME");
    if (!home.empty()) {
        return directcut::path_to_utf8(directcut::utf8_to_path(home) / ".config" / "DirectCut" / "engines" / "providers.json");
    }
    return "providers.json";
}

bool is_safe_http_url(const std::string& url) {
    const std::string u = lower_pv(trim_pv(url));
    return u.rfind("http://", 0) == 0 || u.rfind("https://", 0) == 0;
}

std::string mask_api_key(const std::string& key) {
    if (key.empty()) return "";
    if (key.size() <= 4) return "****";
    return "****" + key.substr(key.size() - 4);
}

nlohmann::json to_masked_json(const AiProviderConfig& cfg) {
    return {
        {"id", cfg.id},
        {"name", cfg.name},
        {"kind", cfg.kind},
        {"baseUrl", cfg.base_url},
        {"hasApiKey", !cfg.api_key.empty()},
        {"apiKeyMasked", mask_api_key(cfg.api_key)},
        {"defaultImageModel", cfg.default_image_model},
        {"defaultVideoModel", cfg.default_video_model},
        {"defaultVlmModel", cfg.default_vlm_model},
        {"defaultTtsModel", cfg.default_tts_model},
        {"capabilities", cfg.capabilities},
        {"enabled", cfg.enabled},
        {"notes", cfg.notes}
    };
}

nlohmann::json to_json(const ProviderRoutingConfig& r) {
    return {
        {"imageProviderId", r.image_provider_id},
        {"videoProviderId", r.video_provider_id},
        {"vlmProviderId", r.vlm_provider_id},
        {"ttsProviderId", r.tts_provider_id},
        {"preferLocal", r.prefer_local}
    };
}

nlohmann::json to_masked_json(const ProvidersStore& store) {
    nlohmann::json arr = nlohmann::json::array();
    for (const auto& p : store.providers) {
        arr.push_back(to_masked_json(p));
    }
    return {
        {"version", store.version},
        {"configPath", resolve_providers_config_path()},
        {"providers", std::move(arr)},
        {"routing", to_json(store.routing)}
    };
}

ProvidersStore load_providers_store(std::string* err_out) {
    ProvidersStore store;
    const fs::path p = directcut::utf8_to_path(resolve_providers_config_path());
    std::error_code ec;
    if (!fs::exists(p, ec) || !fs::is_regular_file(p, ec)) {
        return store;
    }
    std::ifstream ifs(p, std::ios::binary);
    if (!ifs.is_open()) {
        if (err_out) *err_out = "Failed opening providers config: " + directcut::path_to_utf8(p);
        return store;
    }
    std::string raw((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
    if (trim_pv(raw).empty()) return store;
    try {
        const nlohmann::json j = nlohmann::json::parse(raw);
        store.version = j.value("version", 1);
        if (j.contains("providers") && j.at("providers").is_array()) {
            for (const auto& item : j.at("providers")) {
                AiProviderConfig c = provider_from_json(item);
                if (!c.id.empty() && is_valid_provider_kind(c.kind) && is_safe_http_url(c.base_url)) {
                    store.providers.push_back(std::move(c));
                }
            }
        }
        if (j.contains("routing") && j.at("routing").is_object()) {
            const auto& r = j.at("routing");
            store.routing.image_provider_id = sanitize_provider_id(r.value("imageProviderId", r.value("image_provider_id", "")));
            store.routing.video_provider_id = sanitize_provider_id(r.value("videoProviderId", r.value("video_provider_id", "")));
            store.routing.vlm_provider_id = sanitize_provider_id(r.value("vlmProviderId", r.value("vlm_provider_id", "")));
            store.routing.tts_provider_id = sanitize_provider_id(r.value("ttsProviderId", r.value("tts_provider_id", "")));
            store.routing.prefer_local = r.value("preferLocal", r.value("prefer_local", true));
        }
    } catch (const std::exception& e) {
        if (err_out) *err_out = std::string("Invalid providers.json: ") + e.what();
    }
    return store;
}

bool save_providers_store(const ProvidersStore& store, std::string* err_out) {
    nlohmann::json arr = nlohmann::json::array();
    for (const auto& c : store.providers) {
        arr.push_back(provider_to_storage_json(c));
    }
    const nlohmann::json doc = {
        {"version", store.version},
        {"providers", std::move(arr)},
        {"routing", to_json(store.routing)}
    };
    return write_bytes_atomic(resolve_providers_config_path(), doc.dump(2) + "\n", err_out);
}

std::optional<AiProviderConfig> find_provider_by_id(const ProvidersStore& store, const std::string& id) {
    const std::string key = sanitize_provider_id(id);
    if (key.empty()) return std::nullopt;
    for (const auto& p : store.providers) {
        if (p.id == key) return p;
    }
    return std::nullopt;
}

std::optional<AiProviderConfig> upsert_provider_config(
    const nlohmann::json& raw_provider,
    std::string* err_out) {
    if (!raw_provider.is_object()) {
        if (err_out) *err_out = "provider must be a JSON object";
        return std::nullopt;
    }
    AiProviderConfig incoming = provider_from_json(raw_provider);
    if (incoming.id.empty()) {
        incoming.id = "prov-" + directcut::generate_uuid().substr(0, 8);
    }
    if (incoming.name.empty()) incoming.name = incoming.id;
    if (!is_valid_provider_kind(incoming.kind)) {
        if (err_out) *err_out = "Unsupported provider kind: " + incoming.kind;
        return std::nullopt;
    }
    if (!is_safe_http_url(incoming.base_url)) {
        if (err_out) *err_out = "Provider baseUrl must start with http:// or https://";
        return std::nullopt;
    }
    if (incoming.capabilities.empty()) {
        if (incoming.kind == "tela_remote") incoming.capabilities = {"image", "video"};
        else if (incoming.kind == "ollama_local") incoming.capabilities = {"vlm"};
        else if (incoming.kind == "rest_video_async") incoming.capabilities = {"video"};
        else incoming.capabilities = {"image", "vlm"};
    }

    ProvidersStore store = load_providers_store();
    bool updated = false;
    for (auto& existing : store.providers) {
        if (existing.id == incoming.id) {
            // Preserve stored API key if caller omitted it or passed masked placeholder "****..."
            const bool key_provided = raw_provider.contains("apiKey") || raw_provider.contains("api_key");
            if (!key_provided || (incoming.api_key.rfind("****", 0) == 0)) {
                incoming.api_key = existing.api_key;
            }
            existing = incoming;
            updated = true;
            break;
        }
    }
    if (!updated) {
        if (incoming.api_key.rfind("****", 0) == 0) incoming.api_key.clear();
        store.providers.push_back(incoming);
    }
    if (!save_providers_store(store, err_out)) {
        return std::nullopt;
    }
    return incoming;
}

bool delete_provider_config(const std::string& id, std::string* err_out) {
    const std::string key = sanitize_provider_id(id);
    if (key.empty()) {
        if (err_out) *err_out = "providerId is required";
        return false;
    }
    ProvidersStore store = load_providers_store();
    const size_t before = store.providers.size();
    store.providers.erase(
        std::remove_if(store.providers.begin(), store.providers.end(), [&](const AiProviderConfig& c) {
            return c.id == key;
        }),
        store.providers.end());
    if (store.providers.size() == before) {
        if (err_out) *err_out = "Provider not found: " + key;
        return false;
    }
    if (store.routing.image_provider_id == key) store.routing.image_provider_id.clear();
    if (store.routing.video_provider_id == key) store.routing.video_provider_id.clear();
    if (store.routing.vlm_provider_id == key) store.routing.vlm_provider_id.clear();
    if (store.routing.tts_provider_id == key) store.routing.tts_provider_id.clear();
    return save_providers_store(store, err_out);
}

bool update_provider_routing(const nlohmann::json& raw_routing, std::string* err_out) {
    if (!raw_routing.is_object()) {
        if (err_out) *err_out = "routing must be a JSON object";
        return false;
    }
    ProvidersStore store = load_providers_store();
    if (raw_routing.contains("imageProviderId") || raw_routing.contains("image_provider_id")) {
        store.routing.image_provider_id = sanitize_provider_id(raw_routing.value("imageProviderId", raw_routing.value("image_provider_id", "")));
    }
    if (raw_routing.contains("videoProviderId") || raw_routing.contains("video_provider_id")) {
        store.routing.video_provider_id = sanitize_provider_id(raw_routing.value("videoProviderId", raw_routing.value("video_provider_id", "")));
    }
    if (raw_routing.contains("vlmProviderId") || raw_routing.contains("vlm_provider_id")) {
        store.routing.vlm_provider_id = sanitize_provider_id(raw_routing.value("vlmProviderId", raw_routing.value("vlm_provider_id", "")));
    }
    if (raw_routing.contains("ttsProviderId") || raw_routing.contains("tts_provider_id")) {
        store.routing.tts_provider_id = sanitize_provider_id(raw_routing.value("ttsProviderId", raw_routing.value("tts_provider_id", "")));
    }
    if (raw_routing.contains("preferLocal") || raw_routing.contains("prefer_local")) {
        store.routing.prefer_local = raw_routing.value("preferLocal", raw_routing.value("prefer_local", true));
    }
    return save_providers_store(store, err_out);
}

std::optional<AiProviderConfig> resolve_active_provider(
    const std::string& capability,
    const std::string& explicit_provider_id) {
    const std::string cap = lower_pv(capability);
    const ProvidersStore store = load_providers_store();
    if (!explicit_provider_id.empty()) {
        auto p = find_provider_by_id(store, explicit_provider_id);
        if (p.has_value() && p->enabled) return p;
        return std::nullopt;
    }
    std::string routed_id;
    if (cap == "image") routed_id = store.routing.image_provider_id;
    else if (cap == "video") routed_id = store.routing.video_provider_id;
    else if (cap == "vlm") routed_id = store.routing.vlm_provider_id;
    else if (cap == "tts") routed_id = store.routing.tts_provider_id;

    if (!routed_id.empty()) {
        auto p = find_provider_by_id(store, routed_id);
        if (p.has_value() && p->enabled && has_cap(*p, cap)) return p;
    }
    for (const auto& p : store.providers) {
        if (p.enabled && has_cap(p, cap)) {
            return p;
        }
    }
    return std::nullopt;
}

bool can_satisfy_tool_via_remote_provider(const std::string& tool_name, const nlohmann::json& args) {
    const std::string pid = args.value("providerId", "");
    if (tool_name == "generate_asset_image") {
        return resolve_active_provider("image", pid).has_value();
    }
    if (tool_name == "render_shot_draft" || tool_name == "refine_shot" || tool_name == "batch_render_shots") {
        return resolve_active_provider("video", pid).has_value();
    }
    return false;
}

nlohmann::json test_provider_connection(const std::string& provider_id, int timeout_ms) {
    const ProvidersStore store = load_providers_store();
    auto p_opt = find_provider_by_id(store, provider_id);
    if (!p_opt.has_value()) {
        return {
            {"ok", false},
            {"providerId", provider_id},
            {"error", "Provider not found: " + provider_id}
        };
    }
    const AiProviderConfig& cfg = *p_opt;
    const int to_ms = std::clamp(timeout_ms, 500, 30000);
    std::string probe_url;
    if (cfg.kind == "ollama_local") {
        probe_url = join_url_path(cfg.base_url, "/api/tags");
    } else if (cfg.kind == "rest_video_async") {
        probe_url = join_url_path(cfg.base_url, "/health");
    } else {
        probe_url = join_url_path(cfg.base_url, "/v1/models");
    }

    const auto t0 = std::chrono::steady_clock::now();
    HttpResponse resp = http_get(probe_url, make_auth_headers(cfg), to_ms);
    if (!resp.ok() && cfg.kind == "rest_video_async" && resp.status_code == 404) {
        probe_url = join_url_path(cfg.base_url, "/v1/models");
        resp = http_get(probe_url, make_auth_headers(cfg), to_ms);
    }
    const double latency_ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();

    nlohmann::json models = nlohmann::json::array();
    if (resp.ok() && !resp.body.empty()) {
        try {
            const nlohmann::json j = nlohmann::json::parse(resp.body);
            if (j.contains("data") && j.at("data").is_array()) {
                for (const auto& m : j.at("data")) {
                    if (m.is_object() && m.contains("id") && m.at("id").is_string()) {
                        models.push_back(m.at("id").get<std::string>());
                    }
                }
            } else if (j.contains("models") && j.at("models").is_array()) {
                for (const auto& m : j.at("models")) {
                    if (m.is_object() && m.contains("name") && m.at("name").is_string()) {
                        models.push_back(m.at("name").get<std::string>());
                    } else if (m.is_string()) {
                        models.push_back(m.get<std::string>());
                    }
                }
            }
        } catch (...) {
        }
    }

    return {
        {"ok", resp.ok()},
        {"providerId", cfg.id},
        {"kind", cfg.kind},
        {"probeUrl", probe_url},
        {"statusCode", resp.status_code},
        {"latencyMs", std::round(latency_ms * 10.0) / 10.0},
        {"modelCount", models.size()},
        {"models", std::move(models)},
        {"error", resp.ok() ? "" : (resp.error.empty() ? ("HTTP " + std::to_string(resp.status_code)) : resp.error)}
    };
}

ProviderCallResult render_image_via_provider(
    const StudioShot& shot,
    const std::string& output_path,
    const std::string& explicit_provider_id,
    int timeout_ms) {
    ProviderCallResult res;
    auto p_opt = resolve_active_provider("image", explicit_provider_id);
    if (!p_opt.has_value()) return res;
    const AiProviderConfig& cfg = *p_opt;
    res.attempted = true;
    res.provider_id = cfg.id;
    res.provider_kind = cfg.kind;
    res.model_used = !cfg.default_image_model.empty() ? cfg.default_image_model : shot.image_model;
    res.output_path = output_path;

    const auto t0 = std::chrono::steady_clock::now();
    nlohmann::json body = {
        {"prompt", shot.prompt},
        {"size", std::to_string(std::max(256, shot.width)) + "x" + std::to_string(std::max(256, shot.height))},
        {"n", 1},
        {"response_format", "b64_json"}
    };
    if (!res.model_used.empty()) body["model"] = res.model_used;
    if (shot.seed > 0) body["seed"] = shot.seed;

    const std::string url = join_url_path(cfg.base_url, "/v1/images/generations");
    const HttpResponse resp = http_post_json(url, body, make_auth_headers(cfg), timeout_ms);
    res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    if (!resp.ok()) {
        res.error = resp.error.empty() ? ("HTTP " + std::to_string(resp.status_code) + ": " + resp.body.substr(0, 300)) : resp.error;
        return res;
    }

    try {
        const nlohmann::json j = nlohmann::json::parse(resp.body);
        if (!j.contains("data") || !j.at("data").is_array() || j.at("data").empty()) {
            res.error = "Provider image response missing data[0]";
            return res;
        }
        const auto& d0 = j.at("data").at(0);
        std::string img_bytes;
        if (d0.contains("b64_json") && d0.at("b64_json").is_string()) {
            const std::vector<uint8_t> decoded = directcut::base64_decode_bytes(d0.at("b64_json").get<std::string>());
            if (decoded.empty()) {
                res.error = "Failed decoding base64 image payload";
                return res;
            }
            img_bytes.assign(reinterpret_cast<const char*>(decoded.data()), decoded.size());
        } else if (d0.contains("url") && d0.at("url").is_string()) {
            const std::string dl_url = d0.at("url").get<std::string>();
            if (!is_safe_http_url(dl_url)) {
                res.error = "Rejected non-HTTP image URL returned by provider";
                return res;
            }
            const HttpResponse dl = http_download_bytes(dl_url, {}, 60000);
            if (!dl.ok() || dl.body.empty()) {
                res.error = "Failed downloading provider image URL: " + dl.error;
                return res;
            }
            img_bytes = dl.body;
        } else {
            res.error = "Provider image response contains neither b64_json nor url";
            return res;
        }
        if (!write_bytes_atomic(output_path, img_bytes, &res.error)) {
            return res;
        }
        res.ok = true;
    } catch (const std::exception& e) {
        res.error = std::string("Failed parsing provider image JSON: ") + e.what();
    }
    return res;
}

ProviderCallResult render_video_via_provider(
    const StudioShot& shot,
    QualityTier tier,
    const std::vector<StudioAsset>& assets,
    const std::string& compiled_prompt,
    const std::string& output_path,
    const std::string& explicit_provider_id,
    int timeout_ms,
    const std::atomic<bool>* cancel_flag) {
    ProviderCallResult res;
    auto p_opt = resolve_active_provider("video", explicit_provider_id);
    if (!p_opt.has_value()) return res;
    const AiProviderConfig& cfg = *p_opt;
    res.attempted = true;
    res.provider_id = cfg.id;
    res.provider_kind = cfg.kind;
    res.model_used = !cfg.default_video_model.empty() ? cfg.default_video_model : to_string(shot.mode);
    res.output_path = output_path;

    const auto t0 = std::chrono::steady_clock::now();
    nlohmann::json body = {
        {"prompt", compiled_prompt.empty() ? shot.prompt : compiled_prompt},
        {"mode", to_string(shot.mode)},
        {"tier", to_string(tier)},
        {"width", shot.width > 0 ? shot.width : 1280},
        {"height", shot.height > 0 ? shot.height : 720},
        {"frames", std::max(5, shot.frames)},
        {"fps", shot.fps > 0.0 ? shot.fps : 24.0},
        {"seed", shot.seed}
    };
    if (!cfg.default_video_model.empty()) body["model"] = cfg.default_video_model;
    // Attach first frame if bound
    for (const auto& r : shot.refs) {
        if (r.role == "first_frame") {
            for (const auto& a : assets) {
                if (a.id == r.asset_id) {
                    std::string mime;
                    const std::string b64 = read_file_raw_base64(a.file_path, &mime);
                    if (!b64.empty()) {
                        body["first_frame"] = "data:" + mime + ";base64," + b64;
                    }
                    break;
                }
            }
        }
    }

    const std::string create_url = join_url_path(cfg.base_url, "/v1/videos");
    const HttpResponse create_resp = http_post_json(create_url, body, make_auth_headers(cfg), 30000);
    if (!create_resp.ok()) {
        res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        res.error = create_resp.error.empty() ? ("HTTP " + std::to_string(create_resp.status_code) + ": " + create_resp.body.substr(0, 300)) : create_resp.error;
        return res;
    }

    try {
        nlohmann::json cur = nlohmann::json::parse(create_resp.body);
        std::string video_url = cur.value("url", cur.value("video_url", cur.value("output_url", "")));
        const std::string job_id = cur.value("id", cur.value("job_id", ""));
        std::string status = lower_pv(cur.value("status", video_url.empty() ? "queued" : "completed"));

        const auto deadline = t0 + std::chrono::milliseconds(std::max(10000, timeout_ms));
        while (video_url.empty() && status != "completed" && status != "succeeded" && status != "done") {
            if (cancel_flag && cancel_flag->load()) {
                res.error = "Cancelled while waiting for remote video provider";
                return res;
            }
            if (status == "failed" || status == "error" || status == "cancelled") {
                res.error = cur.value("error", "Remote video job failed");
                return res;
            }
            if (job_id.empty()) {
                res.error = "Remote video response missing job id and video URL";
                return res;
            }
            if (std::chrono::steady_clock::now() >= deadline) {
                res.error = "Timed out waiting for remote video job " + job_id;
                return res;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(400));
            const std::string poll_url = join_url_path(cfg.base_url, "/v1/videos/" + job_id);
            const HttpResponse pr = http_get(poll_url, make_auth_headers(cfg), 15000);
            if (!pr.ok()) continue;
            cur = nlohmann::json::parse(pr.body);
            status = lower_pv(cur.value("status", "running"));
            video_url = cur.value("url", cur.value("video_url", cur.value("output_url", "")));
        }

        if (video_url.empty()) {
            video_url = join_url_path(cfg.base_url, "/v1/videos/" + job_id + "/content");
        } else if (video_url.front() == '/') {
            video_url = join_url_path(cfg.base_url, video_url);
        }
        if (!is_safe_http_url(video_url)) {
            res.error = "Rejected non-HTTP video URL returned by provider";
            return res;
        }
        const HttpResponse dl = http_download_bytes(video_url, make_auth_headers(cfg), 90000);
        if (!dl.ok() || dl.body.empty()) {
            res.error = "Failed downloading remote video bytes: " + dl.error;
            return res;
        }
        if (!write_bytes_atomic(output_path, dl.body, &res.error)) {
            return res;
        }
        res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        res.ok = true;
    } catch (const std::exception& e) {
        res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        res.error = std::string("Failed parsing remote video response: ") + e.what();
    }
    return res;
}

ProviderCallResult synthesize_tts_via_provider(
    const std::string& text,
    const std::string& voice,
    double speed,
    const std::string& output_path,
    const std::string& explicit_provider_id,
    int timeout_ms) {
    ProviderCallResult res;
    auto p_opt = resolve_active_provider("tts", explicit_provider_id);
    if (!p_opt.has_value()) return res;
    const AiProviderConfig& cfg = *p_opt;
    res.attempted = true;
    res.provider_id = cfg.id;
    res.provider_kind = cfg.kind;
    res.model_used = !cfg.default_tts_model.empty() ? cfg.default_tts_model : "tts-1";
    res.output_path = output_path;

    const auto t0 = std::chrono::steady_clock::now();
    const nlohmann::json body = {
        {"model", res.model_used},
        {"input", text},
        {"voice", voice.empty() ? "alloy" : voice},
        {"speed", std::clamp(speed, 0.5, 2.0)},
        {"response_format", "wav"}
    };
    const std::string url = join_url_path(cfg.base_url, "/v1/audio/speech");
    const HttpResponse resp = http_post_json(url, body, make_auth_headers(cfg), timeout_ms);
    res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    if (!resp.ok() || resp.body.empty()) {
        res.error = resp.error.empty() ? ("HTTP " + std::to_string(resp.status_code)) : resp.error;
        return res;
    }
    if (!write_bytes_atomic(output_path, resp.body, &res.error)) {
        return res;
    }
    res.ok = true;
    return res;
}

ProviderCallResult chat_vlm_via_provider(
    const std::string& system_prompt,
    const std::string& user_prompt,
    const std::vector<std::string>& image_paths,
    const std::string& explicit_provider_id,
    int timeout_ms) {
    ProviderCallResult res;
    auto p_opt = resolve_active_provider("vlm", explicit_provider_id);
    if (!p_opt.has_value()) return res;
    const AiProviderConfig& cfg = *p_opt;
    res.attempted = true;
    res.provider_id = cfg.id;
    res.provider_kind = cfg.kind;
    res.model_used = !cfg.default_vlm_model.empty()
        ? cfg.default_vlm_model
        : (cfg.kind == "ollama_local" ? "llava:latest" : "gpt-4o-mini");

    const auto t0 = std::chrono::steady_clock::now();
    if (cfg.kind == "ollama_local") {
        nlohmann::json images_arr = nlohmann::json::array();
        for (const auto& ip : image_paths) {
            const std::string b64 = read_file_raw_base64(ip);
            if (!b64.empty()) images_arr.push_back(b64);
        }
        nlohmann::json msgs = nlohmann::json::array();
        if (!system_prompt.empty()) {
            msgs.push_back({{"role", "system"}, {"content", system_prompt}});
        }
        nlohmann::json umsg = {{"role", "user"}, {"content", user_prompt}};
        if (!images_arr.empty()) umsg["images"] = std::move(images_arr);
        msgs.push_back(std::move(umsg));

        const nlohmann::json body = {
            {"model", res.model_used},
            {"stream", false},
            {"messages", std::move(msgs)}
        };
        const std::string url = join_url_path(cfg.base_url, "/api/chat");
        const HttpResponse resp = http_post_json(url, body, make_auth_headers(cfg), timeout_ms);
        res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        if (!resp.ok()) {
            res.error = resp.error.empty() ? ("HTTP " + std::to_string(resp.status_code)) : resp.error;
            return res;
        }
        try {
            const nlohmann::json j = nlohmann::json::parse(resp.body);
            if (j.contains("message") && j.at("message").is_object()) {
                res.text = j.at("message").value("content", "");
            } else {
                res.text = j.value("response", "");
            }
            res.ok = !trim_pv(res.text).empty();
            if (!res.ok) res.error = "Empty Ollama VLM response";
        } catch (const std::exception& e) {
            res.error = std::string("Invalid Ollama JSON: ") + e.what();
        }
        return res;
    }

    // OpenAI-compatible /v1/chat/completions
    nlohmann::json user_content;
    if (image_paths.empty()) {
        user_content = user_prompt;
    } else {
        user_content = nlohmann::json::array();
        user_content.push_back({{"type", "text"}, {"text", user_prompt}});
        for (const auto& ip : image_paths) {
            std::string mime;
            const std::string b64 = read_file_raw_base64(ip, &mime);
            if (!b64.empty()) {
                user_content.push_back({
                    {"type", "image_url"},
                    {"image_url", {{"url", "data:" + mime + ";base64," + b64}}}
                });
            }
        }
    }
    nlohmann::json msgs = nlohmann::json::array();
    if (!system_prompt.empty()) {
        msgs.push_back({{"role", "system"}, {"content", system_prompt}});
    }
    msgs.push_back({{"role", "user"}, {"content", std::move(user_content)}});

    const nlohmann::json body = {
        {"model", res.model_used},
        {"messages", std::move(msgs)},
        {"temperature", 0.3}
    };
    const std::string url = join_url_path(cfg.base_url, "/v1/chat/completions");
    const HttpResponse resp = http_post_json(url, body, make_auth_headers(cfg), timeout_ms);
    res.wall_sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    if (!resp.ok()) {
        res.error = resp.error.empty() ? ("HTTP " + std::to_string(resp.status_code)) : resp.error;
        return res;
    }
    try {
        const nlohmann::json j = nlohmann::json::parse(resp.body);
        if (j.contains("choices") && j.at("choices").is_array() && !j.at("choices").empty()) {
            const auto& msg = j.at("choices").at(0).at("message");
            res.text = msg.value("content", "");
        }
        res.ok = !trim_pv(res.text).empty();
        if (!res.ok) res.error = "Empty VLM completion content";
    } catch (const std::exception& e) {
        res.error = std::string("Invalid VLM completion JSON: ") + e.what();
    }
    return res;
}

} // namespace directstudio
