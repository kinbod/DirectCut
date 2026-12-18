// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/slimsam_segmenter.hpp"
#include "directcut/ai_engine.hpp"
#include "directcut/str_util.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <functional>
#include <limits>
#include <mutex>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

namespace directcut {

namespace {

constexpr uint32_t kSlimSamInputSize = 1024;
constexpr size_t kMaxEmbeddingCacheFrames = 16;

inline float clamp_f32(float v, float lo, float hi) {
    return std::max(lo, std::min(hi, v));
}

inline void sample_rgba_bilinear(
    const uint8_t* rgba,
    uint32_t sw,
    uint32_t sh,
    double sx,
    double sy,
    float& r_out,
    float& g_out,
    float& b_out
) {
    sx = std::clamp(sx, 0.0, static_cast<double>(sw - 1u));
    sy = std::clamp(sy, 0.0, static_cast<double>(sh - 1u));
    const uint32_t x0 = static_cast<uint32_t>(sx);
    const uint32_t y0 = static_cast<uint32_t>(sy);
    const uint32_t x1 = std::min(sw - 1u, x0 + 1u);
    const uint32_t y1 = std::min(sh - 1u, y0 + 1u);
    const float fx = static_cast<float>(sx - x0);
    const float fy = static_cast<float>(sy - y0);
    const float w00 = (1.0f - fx) * (1.0f - fy);
    const float w10 = fx * (1.0f - fy);
    const float w01 = (1.0f - fx) * fy;
    const float w11 = fx * fy;

    const size_t i00 = (static_cast<size_t>(y0) * sw + x0) * 4u;
    const size_t i10 = (static_cast<size_t>(y0) * sw + x1) * 4u;
    const size_t i01 = (static_cast<size_t>(y1) * sw + x0) * 4u;
    const size_t i11 = (static_cast<size_t>(y1) * sw + x1) * 4u;

    r_out = w00 * rgba[i00 + 0] + w10 * rgba[i10 + 0] + w01 * rgba[i01 + 0] + w11 * rgba[i11 + 0];
    g_out = w00 * rgba[i00 + 1] + w10 * rgba[i10 + 1] + w01 * rgba[i01 + 1] + w11 * rgba[i11 + 1];
    b_out = w00 * rgba[i00 + 2] + w10 * rgba[i10 + 2] + w01 * rgba[i01 + 2] + w11 * rgba[i11 + 2];
}

// Fast sRGB [0..255] -> perceptual OKLab-like triple for uniform geodesic color distances.
inline void rgb255_to_oklab(float r255, float g255, float b255, float& out_l, float& out_a, float& out_b) {
    const float r = r255 * (1.0f / 255.0f);
    const float g = g255 * (1.0f / 255.0f);
    const float b = b255 * (1.0f / 255.0f);
    // Cheap approximate sRGB -> linear (gamma ~2.0) keeps high chroma separation at minimal cost.
    const float rl = r * r;
    const float gl = g * g;
    const float bl = b * b;

    const float l = 0.4122214708f * rl + 0.5363325363f * gl + 0.0514459929f * bl;
    const float m = 0.2119034982f * rl + 0.6806995451f * gl + 0.1073969566f * bl;
    const float s = 0.0883024619f * rl + 0.2817188376f * gl + 0.6299787005f * bl;

    const float l_ = std::cbrt(std::max(0.0f, l));
    const float m_ = std::cbrt(std::max(0.0f, m));
    const float s_ = std::cbrt(std::max(0.0f, s));

    out_l = 0.2104542553f * l_ + 0.7936177850f * m_ - 0.0040720468f * s_;
    out_a = (1.9779984951f * l_ - 2.4285922050f * m_ + 0.4505937099f * s_) * 2.2f;
    out_b = (0.0259040371f * l_ + 0.7827717662f * m_ - 0.8086757660f * s_) * 2.2f;
}

uint64_t hash_rgba_fallback_uid(const uint8_t* rgba, uint32_t width, uint32_t height) {
    uint64_t h = 14695981039346656037ULL;
    const size_t total = static_cast<size_t>(width) * height;
    const size_t stride = std::max<size_t>(1u, total / 256u);
    for (size_t i = 0; i < total; i += stride) {
        const size_t o = i * 4u;
        for (size_t c = 0; c < 4u; ++c) {
            h ^= static_cast<uint64_t>(rgba[o + c]);
            h *= 1099511628211ULL;
        }
    }
    return h | 0x8000000000000000ULL;
}

// ============================================================================
// Thread-Safe 16-Frame LRU Image Embedding Cache for SlimSAM-77 Encoder
// ============================================================================

struct SlimSamEmbeddingKey {
    uint64_t frame_uid = 0;
    uint32_t width = 0;
    uint32_t height = 0;
    std::string encoder_path;

    bool operator==(const SlimSamEmbeddingKey& o) const {
        return frame_uid == o.frame_uid && width == o.width &&
               height == o.height && encoder_path == o.encoder_path;
    }
};

struct SlimSamEmbeddingKeyHash {
    size_t operator()(const SlimSamEmbeddingKey& k) const {
        size_t h = std::hash<uint64_t>{}(k.frame_uid);
        h ^= (std::hash<uint32_t>{}(k.width) + 0x9e3779b9u + (h << 6) + (h >> 2));
        h ^= (std::hash<uint32_t>{}(k.height) + 0x9e3779b9u + (h << 6) + (h >> 2));
        h ^= (std::hash<std::string>{}(k.encoder_path) + 0x9e3779b9u + (h << 6) + (h >> 2));
        return h;
    }
};

struct SlimSamCachedEmbedding {
    uint64_t tick = 0;
    uint32_t model_in_size = kSlimSamInputSize;
    uint32_t scaled_w = kSlimSamInputSize;
    uint32_t scaled_h = kSlimSamInputSize;
    std::vector<OnnxTensorData> encoder_outputs;
};

struct SlimSamCacheState {
    std::mutex mu;
    uint64_t tick = 0;
    std::unordered_map<SlimSamEmbeddingKey, SlimSamCachedEmbedding, SlimSamEmbeddingKeyHash> entries;
    std::unordered_map<std::string, bool> decoder_labels_i64_cache;

    static SlimSamCacheState& shared() {
        static SlimSamCacheState state;
        return state;
    }
};

// ============================================================================
// Stage 1 & Stage 2: SlimSAM-77 ONNX Inference
// ============================================================================

bool resolve_slimsam_models(std::string& out_enc_path, std::string& out_dec_path) {
    out_enc_path.clear();
    out_dec_path.clear();
    const bool has_enc =
        resolve_installed_model_path("slimsam-77-encoder", out_enc_path) ||
        resolve_installed_model_path("slimsam-77-encoder.onnx", out_enc_path) ||
        resolve_installed_model_path("vision_encoder.onnx", out_enc_path);
    if (!has_enc) return false;

    const bool has_dec =
        resolve_installed_model_path("slimsam-77-decoder", out_dec_path) ||
        resolve_installed_model_path("slimsam-77-decoder.onnx", out_dec_path) ||
        resolve_installed_model_path("prompt_encoder_mask_decoder.onnx", out_dec_path);
    return has_dec;
}

bool get_or_compute_slimsam_embeddings(
    uint64_t effective_uid,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const std::string& enc_path,
    SlimSamCachedEmbedding& out_emb
) {
    const SlimSamEmbeddingKey key{effective_uid, width, height, enc_path};
    auto& cache = SlimSamCacheState::shared();
    {
        std::lock_guard<std::mutex> lk(cache.mu);
        if (auto it = cache.entries.find(key); it != cache.entries.end()) {
            it->second.tick = ++cache.tick;
            out_emb = it->second;
            return true;
        }
    }

    const OnnxModelIoSpec enc_io = inspect_onnx_model_io(enc_path);
    if (!enc_io.valid || enc_io.input_names.empty() || enc_io.output_names.empty()) {
        return false;
    }

    uint32_t model_in_size = kSlimSamInputSize;
    if (!enc_io.input_shapes.empty() && enc_io.input_shapes[0].size() == 4) {
        const auto& s = enc_io.input_shapes[0];
        if (s[2] >= 256 && s[2] <= 1024 && s[3] == s[2]) {
            model_in_size = static_cast<uint32_t>(s[2]);
        }
    }

    const uint32_t long_edge = std::max(width, height);
    const double scale = static_cast<double>(model_in_size) / static_cast<double>(std::max<uint32_t>(1u, long_edge));
    const uint32_t scaled_w = std::clamp<uint32_t>(
        static_cast<uint32_t>(std::lround(static_cast<double>(width) * scale)), 1u, model_in_size
    );
    const uint32_t scaled_h = std::clamp<uint32_t>(
        static_cast<uint32_t>(std::lround(static_cast<double>(height) * scale)), 1u, model_in_size
    );

    // Aspect-preserving resize + ImageNet normalization + bottom-right 0-padding into Float32[1, 3, S, S].
    const size_t plane = static_cast<size_t>(model_in_size) * model_in_size;
    OnnxTensorData pixel_in;
    pixel_in.name = enc_io.input_names[0];
    pixel_in.dtype = OnnxDType::Float32;
    pixel_in.shape = {1, 3, static_cast<int64_t>(model_in_size), static_cast<int64_t>(model_in_size)};
    pixel_in.f32.assign(3u * plane, 0.0f);

    constexpr float kMean[3] = {0.485f, 0.456f, 0.406f};
    constexpr float kInvStd[3] = {1.0f / 0.229f, 1.0f / 0.224f, 1.0f / 0.225f};

    for (uint32_t y = 0; y < scaled_h; ++y) {
        const double sy = (static_cast<double>(y) + 0.5) * static_cast<double>(height) / static_cast<double>(scaled_h) - 0.5;
        for (uint32_t x = 0; x < scaled_w; ++x) {
            const double sx = (static_cast<double>(x) + 0.5) * static_cast<double>(width) / static_cast<double>(scaled_w) - 0.5;
            float r = 0.0f, g = 0.0f, b = 0.0f;
            sample_rgba_bilinear(rgba, width, height, sx, sy, r, g, b);
            const size_t idx = static_cast<size_t>(y) * model_in_size + x;
            pixel_in.f32[0u * plane + idx] = (r * (1.0f / 255.0f) - kMean[0]) * kInvStd[0];
            pixel_in.f32[1u * plane + idx] = (g * (1.0f / 255.0f) - kMean[1]) * kInvStd[1];
            pixel_in.f32[2u * plane + idx] = (b * (1.0f / 255.0f) - kMean[2]) * kInvStd[2];
        }
    }

    std::vector<OnnxTensorData> enc_outputs;
    std::string run_err;
    if (!run_onnx_session_multi(enc_path, {pixel_in}, {}, enc_outputs, &run_err) || enc_outputs.empty()) {
        return false;
    }

    SlimSamCachedEmbedding fresh;
    fresh.model_in_size = model_in_size;
    fresh.scaled_w = scaled_w;
    fresh.scaled_h = scaled_h;
    fresh.encoder_outputs = std::move(enc_outputs);

    {
        std::lock_guard<std::mutex> lk(cache.mu);
        if (cache.entries.size() >= kMaxEmbeddingCacheFrames && cache.entries.find(key) == cache.entries.end()) {
            auto victim = cache.entries.begin();
            for (auto it = cache.entries.begin(); it != cache.entries.end(); ++it) {
                if (it->second.tick < victim->second.tick) victim = it;
            }
            cache.entries.erase(victim);
        }
        fresh.tick = ++cache.tick;
        cache.entries[key] = fresh;
    }

    out_emb = std::move(fresh);
    return true;
}

bool try_run_slimsam_onnx(
    uint64_t frame_uid,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const InteractiveMatteConfig& cfg,
    std::vector<float>& out_prob,
    uint32_t& out_pw,
    uint32_t& out_ph
) {
    if (!onnx_runtime_available() || cfg.points.empty()) return false;

    std::string enc_path;
    std::string dec_path;
    if (!resolve_slimsam_models(enc_path, dec_path)) return false;

    const uint64_t eff_uid = (frame_uid != 0) ? frame_uid : hash_rgba_fallback_uid(rgba, width, height);
    SlimSamCachedEmbedding emb;
    if (!get_or_compute_slimsam_embeddings(eff_uid, rgba, width, height, enc_path, emb)) {
        return false;
    }
    if (emb.encoder_outputs.empty()) return false;

    const OnnxModelIoSpec dec_io = inspect_onnx_model_io(dec_path);
    if (!dec_io.valid || dec_io.input_names.empty() || dec_io.output_names.empty()) {
        return false;
    }

    const int64_t num_pts = static_cast<int64_t>(cfg.points.size());
    std::vector<float> coords_flat(static_cast<size_t>(num_pts) * 2u, 0.0f);
    std::vector<float> labels_f32(static_cast<size_t>(num_pts), 1.0f);
    std::vector<int64_t> labels_i64(static_cast<size_t>(num_pts), 1);

    for (size_t i = 0; i < cfg.points.size(); ++i) {
        const double nx = std::clamp(cfg.points[i].x, 0.0, 1.0);
        const double ny = std::clamp(cfg.points[i].y, 0.0, 1.0);
        coords_flat[i * 2u + 0] = static_cast<float>(nx * static_cast<double>(emb.scaled_w));
        coords_flat[i * 2u + 1] = static_cast<float>(ny * static_cast<double>(emb.scaled_h));
        labels_f32[i] = cfg.points[i].positive ? 1.0f : 0.0f;
        labels_i64[i] = cfg.points[i].positive ? 1 : 0;
    }

    // Locate image_embeddings and image_positional_embeddings reliably by output name (falling back to slot 0/1).
    const OnnxTensorData* img_emb_tensor = &emb.encoder_outputs[0];
    const OnnxTensorData* pos_emb_tensor = (emb.encoder_outputs.size() > 1u)
        ? &emb.encoder_outputs[1]
        : &emb.encoder_outputs[0];
    for (const auto& eo : emb.encoder_outputs) {
        const std::string low_eo = to_lower_ascii(eo.name);
        if (low_eo.find("pos") != std::string::npos && low_eo.find("embed") != std::string::npos) {
            pos_emb_tensor = &eo;
        } else if (low_eo.find("image_embed") != std::string::npos ||
                   (low_eo.find("embed") != std::string::npos && low_eo.find("pos") == std::string::npos)) {
            img_emb_tensor = &eo;
        }
    }

    // Real Xenova SlimSAM-77 decoder (`input_points : FLOAT [1,1,N,2]`, `input_labels : INT64 [1,1,N]`)
    // expects INT64 labels; try INT64 first to avoid triggering a spurious DirectML fallback on first Run.
    bool prefer_labels_i64 = true;
    {
        auto& cache = SlimSamCacheState::shared();
        std::lock_guard<std::mutex> lk(cache.mu);
        if (auto it = cache.decoder_labels_i64_cache.find(dec_path); it != cache.decoder_labels_i64_cache.end()) {
            prefer_labels_i64 = it->second;
        } else {
            for (size_t i = 0; i < dec_io.input_names.size(); ++i) {
                const std::string low = to_lower_ascii(dec_io.input_names[i]);
                if (low.find("label") != std::string::npos) {
                    const size_t rank = (i < dec_io.input_shapes.size()) ? dec_io.input_shapes[i].size() : 0u;
                    if (low == "point_labels" && rank == 2u) {
                        prefer_labels_i64 = false;
                    } else {
                        prefer_labels_i64 = true;
                    }
                    break;
                }
            }
        }
    }

    auto build_decoder_inputs = [&](bool labels_as_int64) -> std::vector<OnnxTensorData> {
        std::vector<OnnxTensorData> inputs;
        inputs.reserve(dec_io.input_names.size());
        for (size_t i = 0; i < dec_io.input_names.size(); ++i) {
            const std::string& name = dec_io.input_names[i];
            const std::string low = to_lower_ascii(name);
            const size_t rank = (i < dec_io.input_shapes.size()) ? dec_io.input_shapes[i].size() : 0u;

            if (low.find("pos") != std::string::npos && low.find("embed") != std::string::npos) {
                OnnxTensorData t = *pos_emb_tensor;
                t.name = name;
                inputs.push_back(std::move(t));
            } else if (low.find("embed") != std::string::npos) {
                OnnxTensorData t = *img_emb_tensor;
                t.name = name;
                inputs.push_back(std::move(t));
            } else if (low.find("point") != std::string::npos || low.find("coord") != std::string::npos) {
                OnnxTensorData t;
                t.name = name;
                t.dtype = OnnxDType::Float32;
                const bool use_4d = (rank == 4u) || (rank == 0u && low == "input_points");
                t.shape = use_4d
                    ? std::vector<int64_t>{1, 1, num_pts, 2}
                    : std::vector<int64_t>{1, num_pts, 2};
                t.f32 = coords_flat;
                inputs.push_back(std::move(t));
            } else if (low.find("label") != std::string::npos) {
                OnnxTensorData t;
                t.name = name;
                const bool use_3d = (rank == 3u) || (rank == 0u && low == "input_labels");
                t.shape = use_3d
                    ? std::vector<int64_t>{1, 1, num_pts}
                    : std::vector<int64_t>{1, num_pts};
                if (labels_as_int64) {
                    t.dtype = OnnxDType::Int64;
                    t.i64 = labels_i64;
                } else {
                    t.dtype = OnnxDType::Float32;
                    t.f32 = labels_f32;
                }
                inputs.push_back(std::move(t));
            } else if (low.find("has_mask") != std::string::npos) {
                OnnxTensorData t;
                t.name = name;
                t.dtype = OnnxDType::Float32;
                t.shape = {1};
                t.f32 = {0.0f};
                inputs.push_back(std::move(t));
            } else if (low.find("mask_input") != std::string::npos || low.find("input_mask") != std::string::npos) {
                OnnxTensorData t;
                t.name = name;
                t.dtype = OnnxDType::Float32;
                t.shape = {1, 1, 256, 256};
                t.f32.assign(256u * 256u, 0.0f);
                inputs.push_back(std::move(t));
            } else if (low.find("orig_im_size") != std::string::npos || low.find("original_size") != std::string::npos) {
                OnnxTensorData t;
                t.name = name;
                t.dtype = OnnxDType::Float32;
                t.shape = {2};
                t.f32 = {static_cast<float>(height), static_cast<float>(width)};
                inputs.push_back(std::move(t));
            } else if (i == 0) {
                OnnxTensorData t = *img_emb_tensor;
                t.name = name;
                inputs.push_back(std::move(t));
            }
        }
        return inputs;
    };

    std::vector<OnnxTensorData> dec_outputs;
    std::string run_err;
    bool used_labels_i64 = prefer_labels_i64;
    if (!run_onnx_session_multi(dec_path, build_decoder_inputs(prefer_labels_i64), {}, dec_outputs, &run_err)) {
        used_labels_i64 = !prefer_labels_i64;
        if (!run_onnx_session_multi(dec_path, build_decoder_inputs(used_labels_i64), {}, dec_outputs, &run_err)) {
            return false;
        }
    }
    {
        auto& cache = SlimSamCacheState::shared();
        std::lock_guard<std::mutex> lk(cache.mu);
        cache.decoder_labels_i64_cache[dec_path] = used_labels_i64;
    }
    if (dec_outputs.empty()) return false;

    auto extract_floats = [](const OnnxTensorData& td) -> std::vector<float> {
        if (td.dtype == OnnxDType::Float32) return td.f32;
        if (td.dtype == OnnxDType::Float16) {
            std::vector<float> v(td.f16.size());
            for (size_t i = 0; i < td.f16.size(); ++i) v[i] = fp16_to_float32(td.f16[i]);
            return v;
        }
        return {};
    };

    // Identify IoU score tensor and predicted masks tensor.
    const OnnxTensorData* iou_tensor = nullptr;
    const OnnxTensorData* mask_tensor = nullptr;
    for (const auto& ot : dec_outputs) {
        const std::string low = to_lower_ascii(ot.name);
        if (low.find("iou") != std::string::npos || low.find("score") != std::string::npos) {
            iou_tensor = &ot;
        } else if (low.find("mask") != std::string::npos) {
            if (!mask_tensor || ot.shape.size() >= mask_tensor->shape.size()) {
                mask_tensor = &ot;
            }
        }
    }
    if (!mask_tensor) {
        for (const auto& ot : dec_outputs) {
            if (ot.shape.size() >= 3 && ot.shape.back() >= 32) {
                mask_tensor = &ot;
                break;
            }
        }
    }
    if (!mask_tensor || mask_tensor->shape.size() < 2) return false;

    const std::vector<float> mask_vals = extract_floats(*mask_tensor);
    if (mask_vals.empty()) return false;

    const size_t nd = mask_tensor->shape.size();
    const uint32_t mh = static_cast<uint32_t>(std::max<int64_t>(1, mask_tensor->shape[nd - 2]));
    const uint32_t mw = static_cast<uint32_t>(std::max<int64_t>(1, mask_tensor->shape[nd - 1]));
    const size_t slice_elems = static_cast<size_t>(mw) * mh;
    if (slice_elems == 0 || mask_vals.size() < slice_elems) return false;

    // Crop dimensions of valid (non-padded) image region inside the padded square mask space.
    const bool already_orig_size = (mw == width && mh == height);
    const double denom = static_cast<double>(std::max<uint32_t>(1u, emb.model_in_size));
    const double crop_ratio_x = already_orig_size ? 1.0 : (static_cast<double>(emb.scaled_w) / denom);
    const double crop_ratio_y = already_orig_size ? 1.0 : (static_cast<double>(emb.scaled_h) / denom);
    const uint32_t valid_mw = std::clamp<uint32_t>(static_cast<uint32_t>(std::lround(static_cast<double>(mw) * crop_ratio_x)), 1u, mw);
    const uint32_t valid_mh = std::clamp<uint32_t>(static_cast<uint32_t>(std::lround(static_cast<double>(mh) * crop_ratio_y)), 1u, mh);

    const size_t num_masks = mask_vals.size() / slice_elems;
    const std::vector<float> ious = iou_tensor ? extract_floats(*iou_tensor) : std::vector<float>{};

    auto slice_is_logits = [&](const float* slice) -> bool {
        float mn = slice[0];
        float mx = slice[0];
        for (size_t i = 1u; i < slice_elems; ++i) {
            mn = std::min(mn, slice[i]);
            mx = std::max(mx, slice[i]);
        }
        return (mn < -0.05f || mx > 1.05f);
    };

    auto raw_to_prob = [](float raw, bool as_logits) -> float {
        return as_logits
            ? (1.0f / (1.0f + std::exp(-std::clamp(raw, -20.0f, 20.0f))))
            : clamp_f32(raw, 0.0f, 1.0f);
    };

    // Multi-candidate mask selection combining predicted IoU, positive/negative prompt consistency,
    // and full-frame / empty-mask degeneracy penalties (prevents SlimSAM whole-frame mask[0] from winning).
    size_t best_idx = 0;
    bool best_is_logits = slice_is_logits(mask_vals.data());
    if (num_masks > 1u) {
        double best_score = -1e18;
        const double valid_area = static_cast<double>(static_cast<size_t>(valid_mw) * valid_mh);
        for (size_t m = 0; m < num_masks; ++m) {
            const float* slice = mask_vals.data() + m * slice_elems;
            const bool cand_logits = slice_is_logits(slice);

            double score = (m < ious.size() && std::isfinite(ious[m])) ? static_cast<double>(ious[m]) : 0.0;

            size_t fg_pixels = 0;
            for (uint32_t y = 0; y < valid_mh; ++y) {
                const float* row = slice + static_cast<size_t>(y) * mw;
                for (uint32_t x = 0; x < valid_mw; ++x) {
                    if (raw_to_prob(row[x], cand_logits) > 0.5f) ++fg_pixels;
                }
            }
            const double fg_ratio = (valid_area > 0.0) ? (static_cast<double>(fg_pixels) / valid_area) : 0.0;
            if (fg_ratio > 0.90 || fg_ratio < 0.002) {
                score -= 2.5;
            }

            for (const auto& pt : cfg.points) {
                const double nx = std::clamp(pt.x, 0.0, 1.0);
                const double ny = std::clamp(pt.y, 0.0, 1.0);
                const uint32_t mx = std::min(valid_mw - 1u, static_cast<uint32_t>(std::lround(nx * static_cast<double>(valid_mw - 1u))));
                const uint32_t my = std::min(valid_mh - 1u, static_cast<uint32_t>(std::lround(ny * static_cast<double>(valid_mh - 1u))));
                const double p = static_cast<double>(raw_to_prob(slice[static_cast<size_t>(my) * mw + mx], cand_logits));
                if (pt.positive) {
                    score += 1.5 * p;
                    if (p < 0.5) score -= 3.0 * (0.5 - p);
                } else {
                    score += 1.5 * (1.0 - p);
                    if (p > 0.5) score -= 4.0 * (p - 0.5);
                }
            }

            if (score > best_score) {
                best_score = score;
                best_idx = m;
                best_is_logits = cand_logits;
            }
        }
    }

    const float* best_slice = mask_vals.data() + best_idx * slice_elems;
    const bool is_logits = best_is_logits;

    out_pw = valid_mw;
    out_ph = valid_mh;
    std::vector<float> raw_prob(static_cast<size_t>(valid_mw) * valid_mh, 0.0f);
    for (uint32_t y = 0; y < valid_mh; ++y) {
        for (uint32_t x = 0; x < valid_mw; ++x) {
            const float raw = best_slice[static_cast<size_t>(y) * mw + x];
            raw_prob[static_cast<size_t>(y) * valid_mw + x] = raw_to_prob(raw, is_logits);
        }
    }

    // Light edge-aware guided filter refinement aligning low-res 256x256 mask borders to source luminance edges.
    if (valid_mw >= 16u && valid_mh >= 16u) {
        std::vector<float> guide(static_cast<size_t>(valid_mw) * valid_mh, 0.0f);
        for (uint32_t y = 0; y < valid_mh; ++y) {
            const double sy = (static_cast<double>(y) + 0.5) * static_cast<double>(height) / static_cast<double>(valid_mh) - 0.5;
            for (uint32_t x = 0; x < valid_mw; ++x) {
                const double sx = (static_cast<double>(x) + 0.5) * static_cast<double>(width) / static_cast<double>(valid_mw) - 0.5;
                float r = 0.0f, g = 0.0f, b = 0.0f;
                sample_rgba_bilinear(rgba, width, height, sx, sy, r, g, b);
                guide[static_cast<size_t>(y) * valid_mw + x] = (0.299f * r + 0.587f * g + 0.114f * b) * (1.0f / 255.0f);
            }
        }
        out_prob.assign(raw_prob.size(), 0.0f);
        detail::matte_fast_guided_filter_f32(guide.data(), raw_prob.data(), out_prob.data(), valid_mw, valid_mh, 1, 0.01f);
        for (float& v : out_prob) {
            v = clamp_f32(v, 0.0f, 1.0f);
        }
    } else {
        out_prob = std::move(raw_prob);
    }
    return true;
}

// ============================================================================
// Pure C++20 Multi-Source Dijkstra 8-Neighbor Geodesic Distance Matting
// ============================================================================

struct GridPoint {
    uint32_t x = 0;
    uint32_t y = 0;
};

void compute_geodesic_distance_field(
    uint32_t w,
    uint32_t h,
    const std::vector<float>& cl,
    const std::vector<float>& ca,
    const std::vector<float>& cb,
    const std::vector<GridPoint>& seeds,
    std::vector<float>& out_dist
) {
    const size_t n = static_cast<size_t>(w) * h;
    constexpr float kInf = std::numeric_limits<float>::infinity();
    out_dist.assign(n, kInf);
    if (seeds.empty() || n == 0) return;

    // Normalize spatial step relative to image size so color edges dominate cleanly regardless of resolution.
    const float spatial_scale = 16.0f / static_cast<float>(std::max<uint32_t>(16u, std::max(w, h)));

    struct HeapNode {
        float dist;
        uint32_t idx;
        bool operator>(const HeapNode& o) const { return dist > o.dist; }
    };
    std::priority_queue<HeapNode, std::vector<HeapNode>, std::greater<HeapNode>> pq;

    for (const auto& s : seeds) {
        const uint32_t sx = std::min(w - 1u, s.x);
        const uint32_t sy = std::min(h - 1u, s.y);
        const uint32_t idx = sy * w + sx;
        if (out_dist[idx] > 0.0f) {
            out_dist[idx] = 0.0f;
            pq.push({0.0f, idx});
        }
    }

    static constexpr int kDx[8] = {-1, 1, 0, 0, -1, 1, -1, 1};
    static constexpr int kDy[8] = {0, 0, -1, 1, -1, -1, 1, 1};
    static constexpr float kStep[8] = {
        1.0f, 1.0f, 1.0f, 1.0f,
        1.41421356f, 1.41421356f, 1.41421356f, 1.41421356f
    };

    const int iw = static_cast<int>(w);
    const int ih = static_cast<int>(h);

    while (!pq.empty()) {
        const HeapNode cur = pq.top();
        pq.pop();
        if (cur.dist > out_dist[cur.idx]) continue;

        const int cx = static_cast<int>(cur.idx % w);
        const int cy = static_cast<int>(cur.idx / w);
        const float pl = cl[cur.idx];
        const float pa = ca[cur.idx];
        const float pb = cb[cur.idx];

        for (int dir = 0; dir < 8; ++dir) {
            const int nx = cx + kDx[dir];
            const int ny = cy + kDy[dir];
            if (nx < 0 || ny < 0 || nx >= iw || ny >= ih) continue;

            const uint32_t nidx = static_cast<uint32_t>(ny) * w + static_cast<uint32_t>(nx);
            const float dl = cl[nidx] - pl;
            const float da = ca[nidx] - pa;
            const float db = cb[nidx] - pb;
            const float color_diff = std::sqrt(dl * dl + da * da + db * db);
            // 8-neighbor geodesic edge cost: dist_spatial * (0.04 * scale + 2.8 * color_diff_L2).
            const float w_edge = kStep[dir] * (0.04f * spatial_scale + 2.8f * color_diff);
            const float nd = cur.dist + w_edge;
            if (nd < out_dist[nidx]) {
                out_dist[nidx] = nd;
                pq.push({nd, nidx});
            }
        }
    }
}

void compute_geodesic_matte_prob(
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const InteractiveMatteConfig& cfg,
    std::vector<float>& out_prob,
    uint32_t& out_pw,
    uint32_t& out_ph
) {
    const uint32_t long_edge = std::max(width, height);
    const double scale = (long_edge > 320u) ? (320.0 / static_cast<double>(long_edge)) : 1.0;
    const uint32_t sw = std::max<uint32_t>(8u, static_cast<uint32_t>(std::lround(static_cast<double>(width) * scale)));
    const uint32_t sh = std::max<uint32_t>(8u, static_cast<uint32_t>(std::lround(static_cast<double>(height) * scale)));
    const size_t sn = static_cast<size_t>(sw) * sh;

    std::vector<float> cl(sn), ca(sn), cb(sn), guide(sn);
    for (uint32_t y = 0; y < sh; ++y) {
        const double sy = (static_cast<double>(y) + 0.5) * static_cast<double>(height) / static_cast<double>(sh) - 0.5;
        for (uint32_t x = 0; x < sw; ++x) {
            const double sx = (static_cast<double>(x) + 0.5) * static_cast<double>(width) / static_cast<double>(sw) - 0.5;
            float r = 0.0f, g = 0.0f, b = 0.0f;
            sample_rgba_bilinear(rgba, width, height, sx, sy, r, g, b);
            const size_t idx = static_cast<size_t>(y) * sw + x;
            rgb255_to_oklab(r, g, b, cl[idx], ca[idx], cb[idx]);
            guide[idx] = (0.299f * r + 0.587f * g + 0.114f * b) * (1.0f / 255.0f);
        }
    }

    std::vector<GridPoint> pos_seeds;
    std::vector<GridPoint> neg_seeds;
    for (const auto& pt : cfg.points) {
        const double nx = std::clamp(pt.x, 0.0, 1.0);
        const double ny = std::clamp(pt.y, 0.0, 1.0);
        const uint32_t gx = std::min(sw - 1u, static_cast<uint32_t>(std::floor(nx * static_cast<double>(sw))));
        const uint32_t gy = std::min(sh - 1u, static_cast<uint32_t>(std::floor(ny * static_cast<double>(sh))));
        if (pt.positive) pos_seeds.push_back({gx, gy});
        else neg_seeds.push_back({gx, gy});
    }

    auto min_color_dist_to = [&](uint32_t x, uint32_t y, const std::vector<GridPoint>& ref_seeds) -> float {
        const size_t idx = static_cast<size_t>(y) * sw + x;
        float best = std::numeric_limits<float>::infinity();
        for (const auto& s : ref_seeds) {
            const size_t sidx = static_cast<size_t>(s.y) * sw + s.x;
            const float dl = cl[idx] - cl[sidx];
            const float da = ca[idx] - ca[sidx];
            const float db = cb[idx] - cb[sidx];
            best = std::min(best, std::sqrt(dl * dl + da * da + db * db));
        }
        return best;
    };

    auto min_spatial_dist_to = [&](uint32_t x, uint32_t y, const std::vector<GridPoint>& ref_seeds) -> float {
        float best = std::numeric_limits<float>::infinity();
        for (const auto& s : ref_seeds) {
            const float dx = static_cast<float>(x) - static_cast<float>(s.x);
            const float dy = static_cast<float>(y) - static_cast<float>(s.y);
            best = std::min(best, std::sqrt(dx * dx + dy * dy));
        }
        return best;
    };

    // Synthesize virtual background anchors along frame borders when only positive points are given.
    if (!pos_seeds.empty() && neg_seeds.empty()) {
        std::vector<GridPoint> border_cands;
        const uint32_t step_x = std::max<uint32_t>(1u, sw / 16u);
        const uint32_t step_y = std::max<uint32_t>(1u, sh / 16u);
        for (uint32_t x = 0; x < sw; x += step_x) {
            border_cands.push_back({x, 0});
            border_cands.push_back({x, sh - 1u});
        }
        for (uint32_t y = 0; y < sh; y += step_y) {
            border_cands.push_back({0, y});
            border_cands.push_back({sw - 1u, y});
        }
        border_cands.push_back({0, 0});
        border_cands.push_back({sw - 1u, 0});
        border_cands.push_back({0, sh - 1u});
        border_cands.push_back({sw - 1u, sh - 1u});

        const float min_sp = 0.08f * static_cast<float>(std::min(sw, sh));
        float max_cd = 0.0f;
        for (const auto& c : border_cands) {
            if (min_spatial_dist_to(c.x, c.y, pos_seeds) >= min_sp) {
                max_cd = std::max(max_cd, min_color_dist_to(c.x, c.y, pos_seeds));
            }
        }
        const float cd_thresh = std::max(0.06f, max_cd * 0.45f);
        for (const auto& c : border_cands) {
            if (min_spatial_dist_to(c.x, c.y, pos_seeds) >= min_sp &&
                min_color_dist_to(c.x, c.y, pos_seeds) >= cd_thresh) {
                neg_seeds.push_back(c);
            }
        }
        if (neg_seeds.empty()) {
            // Fallback for uniform images: pick the corners farthest from positive prompts.
            for (const GridPoint& corner : {GridPoint{0, 0}, GridPoint{sw - 1u, 0}, GridPoint{0, sh - 1u}, GridPoint{sw - 1u, sh - 1u}}) {
                if (min_spatial_dist_to(corner.x, corner.y, pos_seeds) >= min_sp) {
                    neg_seeds.push_back(corner);
                }
            }
            if (neg_seeds.empty()) neg_seeds.push_back({0, 0});
        }
    } else if (pos_seeds.empty() && !neg_seeds.empty()) {
        // Only negative points provided: anchor foreground on the highest-contrast distant border/interior points.
        const float min_sp = 0.12f * static_cast<float>(std::min(sw, sh));
        GridPoint best_pt{sw / 2u, sh / 2u};
        float best_score = -1.0f;
        const uint32_t step_x = std::max<uint32_t>(1u, sw / 16u);
        const uint32_t step_y = std::max<uint32_t>(1u, sh / 16u);
        for (uint32_t y = 0; y < sh; y += step_y) {
            for (uint32_t x = 0; x < sw; x += step_x) {
                const float sd = min_spatial_dist_to(x, y, neg_seeds);
                if (sd < min_sp) continue;
                const float cd = min_color_dist_to(x, y, neg_seeds);
                const float sc = cd * 2.0f + sd / static_cast<float>(std::max(sw, sh));
                if (sc > best_score) {
                    best_score = sc;
                    best_pt = {x, y};
                }
            }
        }
        pos_seeds.push_back(best_pt);
    }

    if (pos_seeds.empty() && neg_seeds.empty()) {
        out_prob.assign(sn, 1.0f);
        out_pw = sw;
        out_ph = sh;
        return;
    }

    std::vector<float> d_pos;
    std::vector<float> d_neg;
    compute_geodesic_distance_field(sw, sh, cl, ca, cb, pos_seeds, d_pos);
    compute_geodesic_distance_field(sw, sh, cl, ca, cb, neg_seeds, d_neg);

    constexpr float kSharpness = 6.5f;
    constexpr float kEps = 1e-6f;
    std::vector<float> raw_prob(sn, 0.0f);
    for (size_t i = 0; i < sn; ++i) {
        const float dp = d_pos[i];
        const float dn = d_neg[i];
        const float ratio = (dn - dp) / (dp + dn + kEps);
        const float z = std::clamp(kSharpness * ratio, -18.0f, 18.0f);
        raw_prob[i] = 1.0f / (1.0f + std::exp(-z));
    }

    // Edge-aware refinement via shared fast guided filter.
    const int gf_rad = std::clamp<int>(static_cast<int>(std::min(sw, sh) / 48u), 1, 3);
    out_prob.assign(sn, 0.0f);
    detail::matte_fast_guided_filter_f32(guide.data(), raw_prob.data(), out_prob.data(), sw, sh, gf_rad, 0.015f);
    out_pw = sw;
    out_ph = sh;
}

} // namespace

void clear_slimsam_embedding_cache() {
    auto& cache = SlimSamCacheState::shared();
    std::lock_guard<std::mutex> lk(cache.mu);
    cache.entries.clear();
    cache.decoder_labels_i64_cache.clear();
    cache.tick = 0;
}

bool compute_interactive_matte_alpha(
    uint64_t frame_uid,
    const uint8_t* rgba,
    uint32_t width,
    uint32_t height,
    const InteractiveMatteConfig& cfg,
    std::vector<uint8_t>& out_alpha,
    std::string* out_backend
) {
    out_alpha.clear();
    if (out_backend) out_backend->clear();
    if (!rgba || width == 0 || height == 0) return false;

    if (cfg.points.empty()) {
        out_alpha.assign(static_cast<size_t>(width) * height, cfg.invert ? 0u : 255u);
        if (out_backend) *out_backend = "noop_empty_prompts";
        return true;
    }

    const std::string eng = to_lower_ascii(trim_ascii(cfg.engine));
    std::vector<float> prob;
    uint32_t pw = 0;
    uint32_t ph = 0;
    std::string backend;

    if (eng != "geodesic") {
        if (try_run_slimsam_onnx(frame_uid, rgba, width, height, cfg, prob, pw, ph)) {
            backend = "slimsam_77_onnx";
        }
    }

    if (prob.empty() || pw == 0 || ph == 0) {
        compute_geodesic_matte_prob(rgba, width, height, cfg, prob, pw, ph);
        backend = "builtin_geodesic_cv";
    }

    const size_t pn = static_cast<size_t>(pw) * ph;
    const double res_scale = static_cast<double>(pw) / static_cast<double>(std::max<uint32_t>(1u, width));

    // Morphological erode (+) / dilate (-) post-processing.
    if (std::abs(cfg.erode) > 0.5) {
        const double raw_r = std::clamp(std::abs(cfg.erode) / 12.5, 0.0, 4.0) * std::max(0.35, res_scale);
        const int morph_r = std::clamp(static_cast<int>(std::lround(raw_r)), 1, 4);
        std::vector<float> morphed(pn, 0.0f);
        detail::matte_separable_morph_f32(prob.data(), morphed.data(), pw, ph, morph_r, cfg.erode > 0.0);
        prob.swap(morphed);
    }

    // Soft edge feathering via separable box blur.
    if (cfg.feather > 0.5) {
        const double raw_f = std::clamp(cfg.feather / 18.0, 0.0, 5.0) * std::max(0.35, res_scale);
        const int f_rad = std::clamp(static_cast<int>(std::lround(raw_f)), 1, 5);
        std::vector<float> blurred(pn, 0.0f);
        detail::matte_separable_box_blur_f32(prob.data(), blurred.data(), pw, ph, f_rad);
        prob.swap(blurred);
    }

    if (cfg.invert) {
        for (float& v : prob) {
            v = 1.0f - clamp_f32(v, 0.0f, 1.0f);
        }
    }

    out_alpha.resize(static_cast<size_t>(width) * height);
    detail::matte_resize_f32_bilinear_to_u8(prob.data(), pw, ph, out_alpha.data(), width, height);
    if (out_backend) *out_backend = backend;
    return true;
}

// ============================================================================
// Cross-Frame Interactive Matte Point Tracking (2-Level Pyramid ZNCC + Sub-Pixel)
// ============================================================================

namespace {

struct TrackerPlane {
    uint32_t w = 0;
    uint32_t h = 0;
    std::array<std::vector<float>, 4> ch; // 0: Luma, 1: R, 2: G, 3: B

    float sample(int c, double x, double y) const {
        const double cx = std::clamp(x, 0.0, static_cast<double>(w - 1u));
        const double cy = std::clamp(y, 0.0, static_cast<double>(h - 1u));
        const uint32_t x0 = static_cast<uint32_t>(cx);
        const uint32_t y0 = static_cast<uint32_t>(cy);
        const uint32_t x1 = std::min(w - 1u, x0 + 1u);
        const uint32_t y1 = std::min(h - 1u, y0 + 1u);
        const float fx = static_cast<float>(cx - static_cast<double>(x0));
        const float fy = static_cast<float>(cy - static_cast<double>(y0));
        const auto& p = ch[static_cast<size_t>(c)];
        const float v00 = p[static_cast<size_t>(y0) * w + x0];
        const float v10 = p[static_cast<size_t>(y0) * w + x1];
        const float v01 = p[static_cast<size_t>(y1) * w + x0];
        const float v11 = p[static_cast<size_t>(y1) * w + x1];
        return (v00 * (1.0f - fx) + v10 * fx) * (1.0f - fy) +
               (v01 * (1.0f - fx) + v11 * fx) * fy;
    }
};

struct TrackerPyramid2 {
    double time = 0.0;
    TrackerPlane lvl0;
    TrackerPlane lvl1;
};

TrackerPyramid2 build_tracker_pyramid(double time_sec, const VideoFrameRGBA& frame) {
    TrackerPyramid2 pyr;
    pyr.time = time_sec;

    const uint32_t long_edge = std::max(frame.width, frame.height);
    const double scale = (long_edge > 320u) ? (320.0 / static_cast<double>(long_edge)) : 1.0;
    const uint32_t w0 = std::max<uint32_t>(8u, static_cast<uint32_t>(std::lround(static_cast<double>(frame.width) * scale)));
    const uint32_t h0 = std::max<uint32_t>(8u, static_cast<uint32_t>(std::lround(static_cast<double>(frame.height) * scale)));
    const size_t n0 = static_cast<size_t>(w0) * h0;

    pyr.lvl0.w = w0;
    pyr.lvl0.h = h0;
    for (size_t c = 0; c < 4u; ++c) pyr.lvl0.ch[c].resize(n0);

    for (uint32_t y = 0; y < h0; ++y) {
        const double sy = (static_cast<double>(y) + 0.5) * static_cast<double>(frame.height) / static_cast<double>(h0) - 0.5;
        for (uint32_t x = 0; x < w0; ++x) {
            const double sx = (static_cast<double>(x) + 0.5) * static_cast<double>(frame.width) / static_cast<double>(w0) - 0.5;
            float r = 0.0f, g = 0.0f, b = 0.0f;
            sample_rgba_bilinear(frame.rgba.data(), frame.width, frame.height, sx, sy, r, g, b);
            const size_t idx = static_cast<size_t>(y) * w0 + x;
            pyr.lvl0.ch[0][idx] = 0.299f * r + 0.587f * g + 0.114f * b;
            pyr.lvl0.ch[1][idx] = r;
            pyr.lvl0.ch[2][idx] = g;
            pyr.lvl0.ch[3][idx] = b;
        }
    }

    const uint32_t w1 = std::max<uint32_t>(4u, w0 / 2u);
    const uint32_t h1 = std::max<uint32_t>(4u, h0 / 2u);
    const size_t n1 = static_cast<size_t>(w1) * h1;
    pyr.lvl1.w = w1;
    pyr.lvl1.h = h1;
    for (size_t c = 0; c < 4u; ++c) {
        pyr.lvl1.ch[c].resize(n1);
        const auto& src = pyr.lvl0.ch[c];
        auto& dst = pyr.lvl1.ch[c];
        for (uint32_t y = 0; y < h1; ++y) {
            const uint32_t y0 = std::min(h0 - 1u, y * 2u);
            const uint32_t y1 = std::min(h0 - 1u, y0 + 1u);
            for (uint32_t x = 0; x < w1; ++x) {
                const uint32_t x0 = std::min(w0 - 1u, x * 2u);
                const uint32_t x1 = std::min(w0 - 1u, x0 + 1u);
                dst[static_cast<size_t>(y) * w1 + x] = 0.25f * (
                    src[static_cast<size_t>(y0) * w0 + x0] +
                    src[static_cast<size_t>(y0) * w0 + x1] +
                    src[static_cast<size_t>(y1) * w0 + x0] +
                    src[static_cast<size_t>(y1) * w0 + x1]
                );
            }
        }
    }
    return pyr;
}

struct PatchTemplate {
    int radius = 4;
    std::vector<float> vals;
    float mean = 0.0f;
    float norm = 0.0f; // sqrt(sum((v - mean)^2))
    float variance = 0.0f;

    void recompute_stats() {
        if (vals.empty()) {
            mean = 0.0f;
            norm = 0.0f;
            variance = 0.0f;
            return;
        }
        double sum = 0.0;
        for (float v : vals) sum += static_cast<double>(v);
        const double m = sum / static_cast<double>(vals.size());
        double sq = 0.0;
        for (float v : vals) {
            const double d = static_cast<double>(v) - m;
            sq += d * d;
        }
        mean = static_cast<float>(m);
        norm = static_cast<float>(std::sqrt(sq));
        variance = static_cast<float>(sq / static_cast<double>(vals.size()));
    }
};

PatchTemplate extract_patch_template(const TrackerPlane& plane, int ch_idx, double cx, double cy, int radius) {
    PatchTemplate tpl;
    tpl.radius = std::max(1, radius);
    const int side = 2 * tpl.radius + 1;
    tpl.vals.resize(static_cast<size_t>(side) * static_cast<size_t>(side), 0.0f);
    size_t k = 0;
    for (int dy = -tpl.radius; dy <= tpl.radius; ++dy) {
        for (int dx = -tpl.radius; dx <= tpl.radius; ++dx) {
            tpl.vals[k++] = plane.sample(ch_idx, cx + static_cast<double>(dx), cy + static_cast<double>(dy));
        }
    }
    tpl.recompute_stats();
    return tpl;
}

float eval_zncc_at_int(
    const TrackerPlane& plane,
    int ch_idx,
    int cx,
    int cy,
    const PatchTemplate& tpl
) {
    const int r = tpl.radius;
    const int iw = static_cast<int>(plane.w);
    const int ih = static_cast<int>(plane.h);
    const float* pix = plane.ch[static_cast<size_t>(ch_idx)].data();
    const size_t n = tpl.vals.size();
    if (n == 0) return -1.0f;

    const bool inside = (cx - r >= 0 && cy - r >= 0 && cx + r < iw && cy + r < ih);
    double sum_p = 0.0;
    double sum_p2 = 0.0;
    double sum_tp = 0.0;
    double sum_abs = 0.0;

    size_t k = 0;
    if (inside) {
        for (int dy = -r; dy <= r; ++dy) {
            const float* row = pix + static_cast<size_t>(cy + dy) * plane.w + static_cast<size_t>(cx - r);
            for (int dx = 0; dx < 2 * r + 1; ++dx) {
                const float p = row[dx];
                const float t = tpl.vals[k++];
                sum_p += static_cast<double>(p);
                sum_p2 += static_cast<double>(p) * static_cast<double>(p);
                sum_tp += static_cast<double>(t) * static_cast<double>(p);
                sum_abs += std::abs(static_cast<double>(p) - static_cast<double>(t));
            }
        }
    } else {
        for (int dy = -r; dy <= r; ++dy) {
            const int yy = std::clamp(cy + dy, 0, ih - 1);
            const float* row = pix + static_cast<size_t>(yy) * plane.w;
            for (int dx = -r; dx <= r; ++dx) {
                const int xx = std::clamp(cx + dx, 0, iw - 1);
                const float p = row[xx];
                const float t = tpl.vals[k++];
                sum_p += static_cast<double>(p);
                sum_p2 += static_cast<double>(p) * static_cast<double>(p);
                sum_tp += static_cast<double>(t) * static_cast<double>(p);
                sum_abs += std::abs(static_cast<double>(p) - static_cast<double>(t));
            }
        }
    }

    const double mean_p = sum_p / static_cast<double>(n);
    const double var_p = std::max(0.0, sum_p2 - sum_p * mean_p);

    // Flat-patch fallback: if either template or candidate patch has negligible texture, score conservatively via MAD.
    if (tpl.norm < 1e-2f || var_p < 1e-4) {
        const double mad = sum_abs / static_cast<double>(n);
        return static_cast<float>(std::clamp(0.45 * (1.0 - mad / 48.0), -1.0, 0.45));
    }

    const double cov = sum_tp - static_cast<double>(tpl.mean) * sum_p;
    const double denom = static_cast<double>(tpl.norm) * std::sqrt(var_p) + 1e-6;
    return static_cast<float>(std::clamp(cov / denom, -1.0, 1.0));
}

double parabolic_peak_offset(float sm, float s0, float sp) {
    const double denom = static_cast<double>(sm) - 2.0 * static_cast<double>(s0) + static_cast<double>(sp);
    if (denom >= -1e-7) return 0.0;
    const double delta = 0.5 * (static_cast<double>(sm) - static_cast<double>(sp)) / denom;
    return std::clamp(delta, -0.5, 0.5);
}

} // namespace

InteractiveMatteTrackResult track_interactive_matte_points_frames(
    const std::vector<std::pair<double, VideoFrameRGBA>>& frames,
    const std::vector<MattePointPrompt>& initial_points,
    double window_radius
) {
    InteractiveMatteTrackResult res;
    if (frames.empty()) {
        res.error = "No video frames provided for interactive matte tracking.";
        return res;
    }
    if (initial_points.empty()) {
        res.error = "No initial interactive matte prompt points provided for tracking.";
        return res;
    }

    // Collect valid frames sorted by ascending timestamp.
    std::vector<size_t> valid_indices;
    valid_indices.reserve(frames.size());
    for (size_t i = 0; i < frames.size(); ++i) {
        const auto& fr = frames[i].second;
        if (fr.width >= 8u && fr.height >= 8u &&
            fr.rgba.size() >= static_cast<size_t>(fr.width) * fr.height * 4u) {
            valid_indices.push_back(i);
        }
    }
    if (valid_indices.empty()) {
        res.error = "No decodable RGBA frames available for interactive matte tracking.";
        return res;
    }
    std::stable_sort(valid_indices.begin(), valid_indices.end(), [&](size_t a, size_t b) {
        return frames[a].first < frames[b].first;
    });

    std::vector<TrackerPyramid2> pyramids;
    pyramids.reserve(valid_indices.size());
    for (size_t idx : valid_indices) {
        const double t = std::isfinite(frames[idx].first) ? std::max(0.0, frames[idx].first) : 0.0;
        pyramids.push_back(build_tracker_pyramid(t, frames[idx].second));
    }

    const double wr = std::isfinite(window_radius) ? std::clamp(window_radius, 0.02, 0.45) : 0.08;
    const uint32_t w0 = pyramids[0].lvl0.w;
    const uint32_t h0 = pyramids[0].lvl0.h;
    const uint32_t w1 = pyramids[0].lvl1.w;
    const uint32_t h1 = pyramids[0].lvl1.h;
    const int min_dim = static_cast<int>(std::min(w0, h0));
    const int max_dim = static_cast<int>(std::max(w0, h0));

    const int search_r0 = std::clamp(static_cast<int>(std::lround(wr * static_cast<double>(max_dim))), 8, std::max(8, max_dim / 2));
    const int search_r1 = std::max(4, (search_r0 + 1) / 2);
    const int base_tpl_r0 = std::clamp(static_cast<int>(std::lround(wr * static_cast<double>(min_dim) * 0.65)), 4, 14);
    const int max_tpl_r0 = std::clamp(min_dim / 3, base_tpl_r0, 32);

    res.point_tracks.reserve(initial_points.size());
    res.samples_analyzed = static_cast<int>(pyramids.size());

    double conf_sum = 0.0;
    size_t conf_cnt = 0;

    for (const auto& pt : initial_points) {
        InteractiveMattePointTrack track;
        track.positive = pt.positive;
        track.keyframes.reserve(pyramids.size());

        const double init_nx = std::isfinite(pt.x) ? std::clamp(pt.x, 0.01, 0.99) : 0.5;
        const double init_ny = std::isfinite(pt.y) ? std::clamp(pt.y, 0.01, 0.99) : 0.5;
        double cur_x = std::clamp(init_nx * static_cast<double>(w0) - 0.5, 0.0, static_cast<double>(w0 - 1u));
        double cur_y = std::clamp(init_ny * static_cast<double>(h0) - 0.5, 0.0, static_cast<double>(h0 - 1u));

        track.keyframes.push_back({pyramids[0].time, init_nx, init_ny});

        if (pyramids.size() == 1u) {
            res.point_tracks.push_back(std::move(track));
            continue;
        }

        // Adaptively choose template radius and highest-contrast channel (handles flat interiors & isoluminant colors).
        int tpl_r0 = base_tpl_r0;
        int best_ch = 0;
        PatchTemplate cur_tpl0;
        for (int attempt = 0; attempt < 4; ++attempt) {
            std::array<PatchTemplate, 4> cands;
            float max_var = -1.0f;
            int cand_ch = 0;
            for (int c = 0; c < 4; ++c) {
                cands[static_cast<size_t>(c)] = extract_patch_template(pyramids[0].lvl0, c, cur_x, cur_y, tpl_r0);
                if (cands[static_cast<size_t>(c)].variance > max_var) {
                    max_var = cands[static_cast<size_t>(c)].variance;
                    cand_ch = c;
                }
            }
            // Prefer Luma unless a single RGB channel has strongly superior contrast (e.g., red vs green isoluminance).
            best_ch = (cands[0].variance >= 16.0f || max_var <= cands[0].variance * 2.5f) ? 0 : cand_ch;
            cur_tpl0 = std::move(cands[static_cast<size_t>(best_ch)]);
            if (cur_tpl0.variance >= 16.0f || tpl_r0 >= max_tpl_r0) break;
            tpl_r0 = std::min(max_tpl_r0, tpl_r0 + std::max(4, tpl_r0 / 2));
        }

        const int tpl_r1 = std::max(3, tpl_r0 / 2);
        const PatchTemplate anchor_tpl0 = cur_tpl0;
        PatchTemplate cur_tpl1 = extract_patch_template(
            pyramids[0].lvl1, best_ch, cur_x * 0.5, cur_y * 0.5, tpl_r1
        );
        const PatchTemplate anchor_tpl1 = cur_tpl1;

        double vx = 0.0;
        double vy = 0.0;
        constexpr float kConfGate = 0.35f;

        for (size_t fi = 1u; fi < pyramids.size(); ++fi) {
            const auto& p0 = pyramids[fi].lvl0;
            const auto& p1 = pyramids[fi].lvl1;

            // 1. Motion-damped center prediction.
            const double pred_x = std::clamp(cur_x + 0.5 * vx, 0.0, static_cast<double>(w0 - 1u));
            const double pred_y = std::clamp(cur_y + 0.5 * vy, 0.0, static_cast<double>(h0 - 1u));

            // 2. Coarse Level-1 pyramid search (stride 2 -> local stride 1).
            const int c1_pred_x = std::clamp(static_cast<int>(std::lround(pred_x * 0.5)), 0, static_cast<int>(w1) - 1);
            const int c1_pred_y = std::clamp(static_cast<int>(std::lround(pred_y * 0.5)), 0, static_cast<int>(h1) - 1);
            const int coarse_stride = (search_r1 > 10) ? 2 : 1;

            int best_c1x = c1_pred_x;
            int best_c1y = c1_pred_y;
            float best_c1_score = -2.0f;

            const int y1_lo = std::max(0, c1_pred_y - search_r1);
            const int y1_hi = std::min(static_cast<int>(h1) - 1, c1_pred_y + search_r1);
            const int x1_lo = std::max(0, c1_pred_x - search_r1);
            const int x1_hi = std::min(static_cast<int>(w1) - 1, c1_pred_x + search_r1);

            for (int y = y1_lo; y <= y1_hi; y += coarse_stride) {
                for (int x = x1_lo; x <= x1_hi; x += coarse_stride) {
                    const float sc = 0.75f * eval_zncc_at_int(p1, best_ch, x, y, cur_tpl1) +
                                     0.25f * eval_zncc_at_int(p1, best_ch, x, y, anchor_tpl1);
                    if (sc > best_c1_score) {
                        best_c1_score = sc;
                        best_c1x = x;
                        best_c1y = y;
                    }
                }
            }
            if (coarse_stride > 1) {
                const int rx0 = best_c1x;
                const int ry0 = best_c1y;
                for (int dy = -1; dy <= 1; ++dy) {
                    const int y = std::clamp(ry0 + dy, 0, static_cast<int>(h1) - 1);
                    for (int dx = -1; dx <= 1; ++dx) {
                        const int x = std::clamp(rx0 + dx, 0, static_cast<int>(w1) - 1);
                        const float sc = 0.75f * eval_zncc_at_int(p1, best_ch, x, y, cur_tpl1) +
                                         0.25f * eval_zncc_at_int(p1, best_ch, x, y, anchor_tpl1);
                        if (sc > best_c1_score) {
                            best_c1_score = sc;
                            best_c1x = x;
                            best_c1y = y;
                        }
                    }
                }
            }

            // 3. Fine Level-0 search (stride 1) around coarse peak + direct local check around prediction.
            auto eval_l0 = [&](int x, int y) -> float {
                return 0.75f * eval_zncc_at_int(p0, best_ch, x, y, cur_tpl0) +
                       0.25f * eval_zncc_at_int(p0, best_ch, x, y, anchor_tpl0);
            };

            const int fine_cx = std::clamp(best_c1x * 2, 0, static_cast<int>(w0) - 1);
            const int fine_cy = std::clamp(best_c1y * 2, 0, static_cast<int>(h0) - 1);
            constexpr int kFineR = 4;
            constexpr int kFineSide = 2 * kFineR + 1;
            std::array<float, kFineSide * kFineSide> fine_grid{};
            fine_grid.fill(-2.0f);

            int best_bx = fine_cx;
            int best_by = fine_cy;
            float best_score = -2.0f;
            int best_gx = kFineR;
            int best_gy = kFineR;
            bool peak_in_fine_grid = true;

            for (int dy = -kFineR; dy <= kFineR; ++dy) {
                const int y = fine_cy + dy;
                if (y < 0 || y >= static_cast<int>(h0)) continue;
                for (int dx = -kFineR; dx <= kFineR; ++dx) {
                    const int x = fine_cx + dx;
                    if (x < 0 || x >= static_cast<int>(w0)) continue;
                    const float sc = eval_l0(x, y);
                    fine_grid[static_cast<size_t>((dy + kFineR) * kFineSide + (dx + kFineR))] = sc;
                    if (sc > best_score) {
                        best_score = sc;
                        best_bx = x;
                        best_by = y;
                        best_gx = dx + kFineR;
                        best_gy = dy + kFineR;
                    }
                }
            }

            // Guard against coarse aliasing on small sub-pixel / 1-2px motions.
            const int p0_cx = std::clamp(static_cast<int>(std::lround(pred_x)), 0, static_cast<int>(w0) - 1);
            const int p0_cy = std::clamp(static_cast<int>(std::lround(pred_y)), 0, static_cast<int>(h0) - 1);
            if (std::abs(p0_cx - fine_cx) > 2 || std::abs(p0_cy - fine_cy) > 2) {
                for (int dy = -3; dy <= 3; ++dy) {
                    const int y = p0_cy + dy;
                    if (y < 0 || y >= static_cast<int>(h0)) continue;
                    for (int dx = -3; dx <= 3; ++dx) {
                        const int x = p0_cx + dx;
                        if (x < 0 || x >= static_cast<int>(w0)) continue;
                        const float sc = eval_l0(x, y);
                        if (sc > best_score) {
                            best_score = sc;
                            best_bx = x;
                            best_by = y;
                            peak_in_fine_grid = false;
                        }
                    }
                }
            }

            // 4. 3x3 parabolic sub-pixel peak refinement.
            double sub_x = 0.0;
            double sub_y = 0.0;
            if (best_bx > 0 && best_bx + 1 < static_cast<int>(w0) &&
                best_by > 0 && best_by + 1 < static_cast<int>(h0)) {
                float sxm = best_score, sxp = best_score, sym = best_score, syp = best_score;
                if (peak_in_fine_grid && best_gx > 0 && best_gx + 1 < kFineSide &&
                    best_gy > 0 && best_gy + 1 < kFineSide) {
                    sxm = fine_grid[static_cast<size_t>(best_gy * kFineSide + (best_gx - 1))];
                    sxp = fine_grid[static_cast<size_t>(best_gy * kFineSide + (best_gx + 1))];
                    sym = fine_grid[static_cast<size_t>((best_gy - 1) * kFineSide + best_gx)];
                    syp = fine_grid[static_cast<size_t>((best_gy + 1) * kFineSide + best_gx)];
                } else {
                    sxm = eval_l0(best_bx - 1, best_by);
                    sxp = eval_l0(best_bx + 1, best_by);
                    sym = eval_l0(best_bx, best_by - 1);
                    syp = eval_l0(best_bx, best_by + 1);
                }
                sub_x = parabolic_peak_offset(sxm, best_score, sxp);
                sub_y = parabolic_peak_offset(sym, best_score, syp);
            }

            const double cand_x = std::clamp(static_cast<double>(best_bx) + sub_x, 0.0, static_cast<double>(w0 - 1u));
            const double cand_y = std::clamp(static_cast<double>(best_by) + sub_y, 0.0, static_cast<double>(h0 - 1u));
            const float conf = clamp_f32(best_score, 0.0f, 1.0f);
            conf_sum += static_cast<double>(conf);
            ++conf_cnt;

            // 5. Confidence & drift gating + gentle template adaptation.
            if (conf >= kConfGate) {
                const double jump = std::hypot(cand_x - cur_x, cand_y - cur_y);
                const double damp = (jump > static_cast<double>(search_r0) * 0.85 && conf < 0.65f) ? 0.5 : 1.0;
                const double next_x = cur_x + (cand_x - cur_x) * damp;
                const double next_y = cur_y + (cand_y - cur_y) * damp;
                const double dx_step = next_x - cur_x;
                const double dy_step = next_y - cur_y;
                vx = 0.65 * dx_step + 0.35 * vx;
                vy = 0.65 * dy_step + 0.35 * vy;
                cur_x = next_x;
                cur_y = next_y;

                if (conf >= 0.72f) {
                    const PatchTemplate obs0 = extract_patch_template(p0, best_ch, cur_x, cur_y, tpl_r0);
                    if (obs0.vals.size() == cur_tpl0.vals.size()) {
                        for (size_t k = 0; k < cur_tpl0.vals.size(); ++k) {
                            const float blended = 0.92f * cur_tpl0.vals[k] + 0.08f * obs0.vals[k];
                            cur_tpl0.vals[k] = 0.85f * blended + 0.15f * anchor_tpl0.vals[k];
                        }
                        cur_tpl0.recompute_stats();
                    }
                    const PatchTemplate obs1 = extract_patch_template(p1, best_ch, cur_x * 0.5, cur_y * 0.5, tpl_r1);
                    if (obs1.vals.size() == cur_tpl1.vals.size()) {
                        for (size_t k = 0; k < cur_tpl1.vals.size(); ++k) {
                            const float blended = 0.92f * cur_tpl1.vals[k] + 0.08f * obs1.vals[k];
                            cur_tpl1.vals[k] = 0.85f * blended + 0.15f * anchor_tpl1.vals[k];
                        }
                        cur_tpl1.recompute_stats();
                    }
                }
            } else {
                // Low confidence: heavily damped inertial hold prevents point fly-away during occlusion/blur.
                cur_x = std::clamp(cur_x + 0.15 * vx, 0.0, static_cast<double>(w0 - 1u));
                cur_y = std::clamp(cur_y + 0.15 * vy, 0.0, static_cast<double>(h0 - 1u));
                vx *= 0.4;
                vy *= 0.4;
            }

            const double out_nx = std::clamp((cur_x + 0.5) / static_cast<double>(w0), 0.01, 0.99);
            const double out_ny = std::clamp((cur_y + 0.5) / static_cast<double>(h0), 0.01, 0.99);
            track.keyframes.push_back({pyramids[fi].time, out_nx, out_ny});
        }

        res.point_tracks.push_back(std::move(track));
    }

    res.mean_confidence = (conf_cnt > 0) ? (conf_sum / static_cast<double>(conf_cnt)) : 1.0;
    res.ok = !res.point_tracks.empty();
    return res;
}

InteractiveMatteTrackResult track_interactive_matte_points(
    const Project& project,
    const Clip& clip,
    DecoderPool& decoders,
    double sample_step_sec,
    double window_radius
) {
    InteractiveMatteTrackResult res;
    if (!clip.interactive_matte.has_value()) {
        res.error = "Clip has no interactive matte configuration.";
        return res;
    }

    std::vector<MattePointPrompt> initial_points = clip.interactive_matte->points;
    if (initial_points.empty() && clip.interactive_matte->has_point_tracks()) {
        initial_points = clip.interactive_matte->evaluate_points_at(0.0);
    }
    if (initial_points.empty()) {
        res.error = "Clip interactive matte has no initial positive/negative prompt points.";
        return res;
    }

    if (!clip.asset_id.has_value() || clip.asset_id->empty()) {
        res.error = "Interactive matte tracking requires a media-backed video or image clip.";
        return res;
    }
    const MediaAsset* asset = project.find_asset(*clip.asset_id);
    if (!asset) {
        res.error = "Referenced media asset not found for interactive matte tracking.";
        return res;
    }
    const std::string media_path =
        (asset->playable_path.has_value() && !asset->playable_path->empty())
            ? *asset->playable_path
            : asset->path;
    if (media_path.empty()) {
        res.error = "Media asset has an empty file path.";
        return res;
    }

    const double clip_dur = std::max(0.0, clip.duration);
    const bool use_proxy = project.is_proxy_enabled();

    // Static images or freeze-frame clips need no cross-frame motion search; return constant clamped tracks.
    if (clip.kind == ClipKind::Image || clip.is_freeze() || clip_dur <= 1e-4) {
        VideoFrameRGBA single_frame;
        const double src_t = std::max(0.0, clip.source_start);
        if (decoders.decode_frame(media_path, src_t, 320u, single_frame, use_proxy) &&
            single_frame.width >= 8u && single_frame.height >= 8u) {
            std::vector<std::pair<double, VideoFrameRGBA>> seq;
            seq.emplace_back(0.0, std::move(single_frame));
            auto single_res = track_interactive_matte_points_frames(seq, initial_points, window_radius);
            if (single_res.ok && clip_dur > 1e-4) {
                for (auto& tr : single_res.point_tracks) {
                    if (!tr.keyframes.empty()) {
                        auto end_kf = tr.keyframes.front();
                        end_kf.time = clip_dur;
                        tr.keyframes.push_back(end_kf);
                    }
                }
            }
            return single_res;
        }
        res.error = "Failed to decode frame for static interactive matte clip.";
        return res;
    }

    // Compute clip-local sample timestamps across [0, clip_dur], capped to <= 240 samples.
    double step = std::isfinite(sample_step_sec) ? std::clamp(sample_step_sec, 0.04, 2.0) : 0.25;
    constexpr size_t kMaxSamples = 240u;
    if (clip_dur / step > static_cast<double>(kMaxSamples - 1u)) {
        step = clip_dur / static_cast<double>(kMaxSamples - 1u);
    }

    std::vector<double> sample_times;
    for (double t = 0.0; t < clip_dur - 1e-4; t += step) {
        sample_times.push_back(t);
        if (sample_times.size() + 1u >= kMaxSamples) break;
    }
    if (sample_times.empty() || clip_dur - sample_times.back() > 1e-3) {
        sample_times.push_back(clip_dur);
    }

    const double src_end = clip.source_time_at(clip.end());
    std::vector<std::pair<double, VideoFrameRGBA>> sampled_frames;
    sampled_frames.reserve(sample_times.size());

    for (double local_t : sample_times) {
        double src_t = clip.source_time_at(clip.start + local_t);
        if (clip.is_reversed()) {
            src_t = clip.source_start + (src_end - src_t);
        }
        if (asset->duration > 1e-3) {
            src_t = std::clamp(src_t, 0.0, std::max(0.0, asset->duration - 1e-3));
        } else {
            src_t = std::max(0.0, src_t);
        }
        VideoFrameRGBA fr;
        if (decoders.decode_frame(media_path, src_t, 320u, fr, use_proxy) &&
            fr.width >= 8u && fr.height >= 8u &&
            fr.rgba.size() >= static_cast<size_t>(fr.width) * fr.height * 4u) {
            sampled_frames.emplace_back(local_t, std::move(fr));
        }
    }

    if (sampled_frames.empty()) {
        res.error = "Failed to decode any video frames from clip asset for matte point tracking.";
        return res;
    }

    return track_interactive_matte_points_frames(sampled_frames, initial_points, window_radius);
}

} // namespace directcut
