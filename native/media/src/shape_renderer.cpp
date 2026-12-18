// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/shape_renderer.hpp"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <list>
#include <mutex>
#include <unordered_map>

namespace directcut {

namespace {

inline uint8_t to_u8(double v) {
    return static_cast<uint8_t>(std::clamp(std::lround(v * 255.0), 0L, 255L));
}

inline double smooth_aa(double d, double half_px) {
    // Smooth coverage: 1.0 well inside (d < -half_px), 0.0 well outside (d > +half_px)
    const double t = std::clamp((half_px - d) / std::max(1e-6, 2.0 * half_px), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
}

inline void hash_combine(uint64_t& h, uint64_t v) {
    h ^= v + 0x9e3779b97f4a7c15ULL + (h << 6) + (h >> 2);
}

uint64_t qd(double v, double scale = 10000.0) {
    if (!std::isfinite(v)) return 0ULL;
    return static_cast<uint64_t>(std::llround(v * scale));
}

uint64_t hash_rgba(const RGBA& c) {
    uint64_t h = qd(c.r);
    hash_combine(h, qd(c.g));
    hash_combine(h, qd(c.b));
    hash_combine(h, qd(c.a));
    return h;
}

uint64_t hash_str(const std::string& s) {
    uint64_t h = 14695981039346656037ULL;
    for (unsigned char ch : s) {
        h ^= ch;
        h *= 1099511628211ULL;
    }
    return h;
}

// 2D SDF primitives centered at (0, 0) in pixel coordinates.

double sd_box(double px, double py, double hw, double hh) {
    const double dx = std::abs(px) - hw;
    const double dy = std::abs(py) - hh;
    const double ox = std::max(dx, 0.0);
    const double oy = std::max(dy, 0.0);
    return std::hypot(ox, oy) + std::min(std::max(dx, dy), 0.0);
}

double sd_rounded_box(double px, double py, double hw, double hh, double r) {
    const double rad = std::clamp(r, 0.0, std::min(hw, hh));
    const double qx = std::abs(px) - hw + rad;
    const double qy = std::abs(py) - hh + rad;
    return std::hypot(std::max(qx, 0.0), std::max(qy, 0.0)) + std::min(std::max(qx, qy), 0.0) - rad;
}

double sd_circle(double px, double py, double r) {
    return std::hypot(px, py) - r;
}

double sd_ellipse(double px, double py, double rx, double ry) {
    const double ax = std::max(1.0, rx);
    const double ay = std::max(1.0, ry);
    const double nx = px / ax;
    const double ny = py / ay;
    const double len = std::hypot(nx, ny);
    if (len < 1e-6) return -std::min(ax, ay);
    const double gx = nx / ax;
    const double gy = ny / ay;
    const double grad = std::max(1e-6, std::hypot(gx, gy));
    // Approximate Euclidean distance via gradient normalization (uniform 1px AA thickness)
    return 0.5 * (len * len - 1.0) / grad;
}

struct Pt2 { double x; double y; };

double sd_polygon(double px, double py, const std::vector<Pt2>& pts) {
    if (pts.size() < 3) return 1e6;
    double d2 = 1e18;
    double s = 1.0;
    const size_t n = pts.size();
    for (size_t i = 0, j = n - 1; i < n; j = i++) {
        const double ex = pts[j].x - pts[i].x;
        const double ey = pts[j].y - pts[i].y;
        const double wx = px - pts[i].x;
        const double wy = py - pts[i].y;
        const double denom = std::max(1e-9, ex * ex + ey * ey);
        const double t = std::clamp((wx * ex + wy * ey) / denom, 0.0, 1.0);
        const double bx = wx - ex * t;
        const double by = wy - ey * t;
        d2 = std::min(d2, bx * bx + by * by);

        const bool c0 = py >= pts[i].y;
        const bool c1 = py < pts[j].y;
        const bool c2 = ex * wy > ey * wx;
        if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) s = -s;
    }
    return s * std::sqrt(d2);
}

std::vector<Pt2> build_polygon_vertices(const ShapeStyle& st, double hw, double hh) {
    std::vector<Pt2> pts;
    if (st.kind == "triangle") {
        // Pointing up (-Y is up in image coordinates)
        pts = {{0.0, -hh}, {hw, hh}, {-hw, hh}};
    } else if (st.kind == "star") {
        const int n = std::clamp(st.points, 3, 16);
        const double r_out = std::min(hw, hh);
        const double r_in = r_out * std::clamp(st.inner_ratio, 0.15, 0.9);
        pts.reserve(static_cast<size_t>(n) * 2);
        for (int i = 0; i < 2 * n; ++i) {
            const double ang = -kPi * 0.5 + (static_cast<double>(i) * kPi) / static_cast<double>(n);
            const double r = (i % 2 == 0) ? r_out : r_in;
            pts.push_back({std::cos(ang) * r, std::sin(ang) * r});
        }
    } else if (st.kind == "arrow") {
        const double shaft_hh = hh * 0.36;
        const double head_x = hw * 0.18;
        pts = {
            {-hw, -shaft_hh},
            {head_x, -shaft_hh},
            {head_x, -hh},
            {hw, 0.0},
            {head_x, hh},
            {head_x, shaft_hh},
            {-hw, shaft_hh}
        };
    }
    return pts;
}

double eval_shape_sdf(const ShapeStyle& st, const std::vector<Pt2>& poly, double px, double py, double hw, double hh) {
    if (st.kind == "rectangle") {
        return sd_box(px, py, hw, hh);
    }
    if (st.kind == "circle") {
        return sd_circle(px, py, std::min(hw, hh));
    }
    if (st.kind == "ellipse") {
        return sd_ellipse(px, py, hw, hh);
    }
    if (st.kind == "capsule") {
        return sd_rounded_box(px, py, hw, hh, std::min(hw, hh));
    }
    if (st.kind == "triangle" || st.kind == "star" || st.kind == "arrow") {
        return sd_polygon(px, py, poly);
    }
    // Default: rounded_rect
    const double min_dim = std::min(hw, hh) * 2.0;
    const double rad = std::clamp(st.corner_radius, 0.0, 0.5) * min_dim;
    return sd_rounded_box(px, py, hw, hh, rad);
}

// Fast 1D separable box blur helper on float alpha mask
void box_blur_separable(std::vector<float>& buf, int w, int h, int rad) {
    if (rad <= 0 || w <= 1 || h <= 1) return;
    std::vector<float> tmp(static_cast<size_t>(w) * h, 0.0f);
    const float inv = 1.0f / static_cast<float>(2 * rad + 1);

    // Horizontal
    for (int y = 0; y < h; ++y) {
        const float* row = &buf[static_cast<size_t>(y) * w];
        float* dst = &tmp[static_cast<size_t>(y) * w];
        float sum = 0.0f;
        for (int k = -rad; k <= rad; ++k) {
            sum += row[std::clamp(k, 0, w - 1)];
        }
        for (int x = 0; x < w; ++x) {
            dst[x] = sum * inv;
            const int sub_i = std::clamp(x - rad, 0, w - 1);
            const int add_i = std::clamp(x + rad + 1, 0, w - 1);
            sum += row[add_i] - row[sub_i];
        }
    }

    // Vertical
    for (int x = 0; x < w; ++x) {
        float sum = 0.0f;
        for (int k = -rad; k <= rad; ++k) {
            sum += tmp[static_cast<size_t>(std::clamp(k, 0, h - 1)) * w + x];
        }
        for (int y = 0; y < h; ++y) {
            buf[static_cast<size_t>(y) * w + x] = sum * inv;
            const int sub_j = std::clamp(y - rad, 0, h - 1);
            const int add_j = std::clamp(y + rad + 1, 0, h - 1);
            sum += tmp[static_cast<size_t>(add_j) * w + x] - tmp[static_cast<size_t>(sub_j) * w + x];
        }
    }
}

struct ShapeCacheEntry {
    uint64_t key = 0;
    size_t bytes = 0;
    std::shared_ptr<const std::vector<uint8_t>> rgba;
};

struct ShapeCache {
    static constexpr size_t kMaxBytes = 64ULL * 1024ULL * 1024ULL;
    std::mutex mu;
    std::list<ShapeCacheEntry> lru;
    std::unordered_map<uint64_t, std::list<ShapeCacheEntry>::iterator> idx;
    size_t total_bytes = 0;

    std::shared_ptr<const std::vector<uint8_t>> get(uint64_t key) {
        std::lock_guard<std::mutex> lock(mu);
        auto it = idx.find(key);
        if (it == idx.end()) return nullptr;
        lru.splice(lru.begin(), lru, it->second);
        return it->second->rgba;
    }

    void put(uint64_t key, std::shared_ptr<const std::vector<uint8_t>> buf) {
        if (!buf || buf->empty() || buf->size() > kMaxBytes / 2) return;
        std::lock_guard<std::mutex> lock(mu);
        if (auto it = idx.find(key); it != idx.end()) {
            total_bytes -= it->second->bytes;
            lru.erase(it->second);
            idx.erase(it);
        }
        const size_t b = buf->size();
        while (total_bytes + b > kMaxBytes && !lru.empty()) {
            auto back = std::prev(lru.end());
            total_bytes -= back->bytes;
            idx.erase(back->key);
            lru.erase(back);
        }
        lru.push_front({key, b, std::move(buf)});
        idx[key] = lru.begin();
        total_bytes += b;
    }
};

ShapeCache& shape_cache() {
    static ShapeCache c;
    return c;
}

} // namespace

uint64_t compute_shape_cache_key(const ShapeStyle& st, uint32_t out_width, uint32_t out_height) {
    uint64_t h = 0x517cc1b727220a95ULL;
    hash_combine(h, hash_str(st.kind));
    hash_combine(h, out_width);
    hash_combine(h, out_height);
    hash_combine(h, qd(st.x));
    hash_combine(h, qd(st.y));
    hash_combine(h, qd(st.width));
    hash_combine(h, qd(st.height));
    hash_combine(h, qd(st.corner_radius));
    hash_combine(h, static_cast<uint64_t>(st.points));
    hash_combine(h, qd(st.inner_ratio));
    hash_combine(h, hash_rgba(st.fill));
    hash_combine(h, st.gradient ? 1ULL : 0ULL);
    if (st.gradient) {
        hash_combine(h, hash_rgba(st.fill_end));
        hash_combine(h, qd(st.gradient_angle));
    }
    hash_combine(h, st.stroke ? 1ULL : 0ULL);
    if (st.stroke) {
        hash_combine(h, hash_rgba(st.stroke_color));
        hash_combine(h, qd(st.stroke_width));
    }
    hash_combine(h, st.shadow ? 1ULL : 0ULL);
    if (st.shadow) {
        hash_combine(h, hash_rgba(st.shadow_color));
        hash_combine(h, qd(st.shadow_opacity));
        hash_combine(h, qd(st.shadow_blur));
        hash_combine(h, qd(st.shadow_distance));
    }
    return h;
}

std::shared_ptr<const std::vector<uint8_t>> render_shape_layer_rgba_shared(
    const ShapeStyle& st,
    uint32_t out_width,
    uint32_t out_height
) {
    if (out_width == 0 || out_height == 0) {
        return std::make_shared<std::vector<uint8_t>>();
    }
    const uint64_t key = compute_shape_cache_key(st, out_width, out_height);
    if (auto hit = shape_cache().get(key)) {
        return hit;
    }

    const int W = static_cast<int>(out_width);
    const int H = static_cast<int>(out_height);
    auto rgba = std::make_shared<std::vector<uint8_t>>(static_cast<size_t>(W) * H * 4, 0);

    const double scale_1080 = static_cast<double>(H) / 1080.0;
    const double cx = st.x * W;
    const double cy = st.y * H;
    const double hw = std::max(2.0, st.width * W * 0.5);
    const double hh = std::max(2.0, st.height * H * 0.5);
    const double half_stroke = st.stroke ? std::max(0.5, st.stroke_width * scale_1080 * 0.5) : 0.0;
    const double aa = 0.75;

    const double eff_hw = (st.kind == "circle" || st.kind == "star") ? std::min(hw, hh) : hw;
    const double eff_hh = (st.kind == "circle" || st.kind == "star") ? std::min(hw, hh) : hh;
    const std::vector<Pt2> poly = build_polygon_vertices(st, hw, hh);
    const double grad_rad = st.gradient_angle * kPi / 180.0;
    const double gx = std::cos(grad_rad);
    const double gy = std::sin(grad_rad);
    const double grad_span = std::max(4.0, std::abs(gx) * eff_hw * 2.0 + std::abs(gy) * eff_hh * 2.0);

    // Bounding box to skip untouched empty background rows/columns without clipping stroke or blur halo
    const double sh_dist = st.shadow ? st.shadow_distance * scale_1080 : 0.0;
    const double sh_blur = st.shadow ? st.shadow_blur * scale_1080 : 0.0;
    const int blur_rad = st.shadow ? std::clamp(static_cast<int>(std::lround(sh_blur * 0.55)), 1, 36) : 0;
    const double blur_reach = st.shadow ? static_cast<double>(blur_rad + std::max(1, blur_rad / 2)) * 1.15 : 0.0;
    const int pad_px = static_cast<int>(std::ceil(half_stroke + std::max(sh_blur * 2.0, blur_reach) + sh_dist + 6.0));
    const int x0 = std::clamp(static_cast<int>(std::floor(cx - hw - pad_px)), 0, W);
    const int x1 = std::clamp(static_cast<int>(std::ceil(cx + hw + pad_px)), 0, W);
    const int y0 = std::clamp(static_cast<int>(std::floor(cy - hh - pad_px)), 0, H);
    const int y1 = std::clamp(static_cast<int>(std::ceil(cy + hh + pad_px)), 0, H);

    std::vector<float> sh_mask;
    if (st.shadow && st.shadow_opacity > 1e-4 && x1 > x0 && y1 > y0) {
        const int bw = x1 - x0;
        const int bh = y1 - y0;
        sh_mask.assign(static_cast<size_t>(bw) * bh, 0.0f);
        const double ox = sh_dist * 0.65;
        const double oy = sh_dist * 0.85;
        for (int yy = 0; yy < bh; ++yy) {
            const double py = static_cast<double>(y0 + yy) + 0.5 - cy - oy;
            for (int xx = 0; xx < bw; ++xx) {
                const double px = static_cast<double>(x0 + xx) + 0.5 - cx - ox;
                const double d = eval_shape_sdf(st, poly, px, py, hw, hh) - half_stroke;
                sh_mask[static_cast<size_t>(yy) * bw + xx] = static_cast<float>(smooth_aa(d, aa));
            }
        }
        box_blur_separable(sh_mask, bw, bh, blur_rad);
        box_blur_separable(sh_mask, bw, bh, std::max(1, blur_rad / 2));
    }

    uint8_t* dst = rgba->data();
    const int bw = std::max(1, x1 - x0);

    for (int y = y0; y < y1; ++y) {
        const double py = static_cast<double>(y) + 0.5 - cy;
        for (int x = x0; x < x1; ++x) {
            const double px = static_cast<double>(x) + 0.5 - cx;
            const double d = eval_shape_sdf(st, poly, px, py, hw, hh);

            // Fill coverage
            double fr = st.fill.r, fg = st.fill.g, fb = st.fill.b, fa = st.fill.a;
            if (st.gradient) {
                const double proj = (px * gx + py * gy) / grad_span + 0.5;
                const double t = std::clamp(proj, 0.0, 1.0);
                fr = st.fill.r + (st.fill_end.r - st.fill.r) * t;
                fg = st.fill.g + (st.fill_end.g - st.fill.g) * t;
                fb = st.fill.b + (st.fill_end.b - st.fill.b) * t;
                fa = st.fill.a + (st.fill_end.a - st.fill.a) * t;
            }
            double out_r = fr;
            double out_g = fg;
            double out_b = fb;
            double out_a = smooth_aa(d, aa) * fa;

            // Centered stroke over fill
            if (st.stroke && st.stroke_width > 0.1 && st.stroke_color.a > 1e-4) {
                const double stroke_cov = smooth_aa(std::abs(d) - half_stroke, aa) * st.stroke_color.a;
                if (stroke_cov > 1e-4) {
                    const double comb_a = stroke_cov + out_a * (1.0 - stroke_cov);
                    if (comb_a > 1e-5) {
                        out_r = (st.stroke_color.r * stroke_cov + out_r * out_a * (1.0 - stroke_cov)) / comb_a;
                        out_g = (st.stroke_color.g * stroke_cov + out_g * out_a * (1.0 - stroke_cov)) / comb_a;
                        out_b = (st.stroke_color.b * stroke_cov + out_b * out_a * (1.0 - stroke_cov)) / comb_a;
                    }
                    out_a = comb_a;
                }
            }

            // Underlying soft drop shadow (only where shadow is visible)
            if (!sh_mask.empty()) {
                const double sh_cov = static_cast<double>(sh_mask[static_cast<size_t>(y - y0) * bw + (x - x0)]) *
                                      st.shadow_opacity * st.shadow_color.a;
                if (sh_cov > 1e-4) {
                    const double final_a = out_a + sh_cov * (1.0 - out_a);
                    if (final_a > 1e-5) {
                        out_r = (out_r * out_a + st.shadow_color.r * sh_cov * (1.0 - out_a)) / final_a;
                        out_g = (out_g * out_a + st.shadow_color.g * sh_cov * (1.0 - out_a)) / final_a;
                        out_b = (out_b * out_a + st.shadow_color.b * sh_cov * (1.0 - out_a)) / final_a;
                    }
                    out_a = final_a;
                }
            }

            if (out_a > 1e-4) {
                const size_t idx = (static_cast<size_t>(y) * W + x) * 4;
                dst[idx + 0] = to_u8(out_r);
                dst[idx + 1] = to_u8(out_g);
                dst[idx + 2] = to_u8(out_b);
                dst[idx + 3] = to_u8(out_a);
            }
        }
    }

    shape_cache().put(key, rgba);
    return rgba;
}

} // namespace directcut
