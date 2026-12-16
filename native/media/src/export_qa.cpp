// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/media_engine.hpp"
#include "directcut/audio_mastering.hpp"
#include "directcut/room_io.hpp"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iomanip>
#include <sstream>

extern "C" {
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/imgutils.h>
#include <libswscale/swscale.h>
}

namespace fs = std::filesystem;

namespace directcut {

namespace {

double compute_luma_u8(uint8_t r, uint8_t g, uint8_t b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

bool detect_edge_safe_violation_rgba(const uint8_t* rgba, uint32_t w, uint32_t h) {
    if (!rgba || w < 40 || h < 40) return false;
    // Inspect bottom 5% strip (caption zone) for sharp high-contrast text edges pushed right up to the outermost 2% border.
    const uint32_t y_outer_start = static_cast<uint32_t>(std::floor(h * 0.97));
    const uint32_t y_safe_start  = static_cast<uint32_t>(std::floor(h * 0.90));
    const uint32_t x_left_end    = std::max<uint32_t>(2, static_cast<uint32_t>(std::ceil(w * 0.03)));
    const uint32_t x_right_start = std::min<uint32_t>(w - 2, static_cast<uint32_t>(std::floor(w * 0.97)));

    auto edge_density = [&](uint32_t x0, uint32_t x1, uint32_t y0, uint32_t y1) -> double {
        uint64_t high_grad = 0;
        uint64_t total = 0;
        for (uint32_t y = y0; y + 1 < y1 && y + 1 < h; ++y) {
            const uint8_t* row = rgba + static_cast<size_t>(y) * w * 4u;
            const uint8_t* row_n = rgba + static_cast<size_t>(y + 1) * w * 4u;
            for (uint32_t x = x0; x + 1 < x1 && x + 1 < w; ++x) {
                const double l0 = compute_luma_u8(row[x * 4u], row[x * 4u + 1u], row[x * 4u + 2u]);
                const double lx = compute_luma_u8(row[(x + 1u) * 4u], row[(x + 1u) * 4u + 1u], row[(x + 1u) * 4u + 2u]);
                const double ly = compute_luma_u8(row_n[x * 4u], row_n[x * 4u + 1u], row_n[x * 4u + 2u]);
                if (std::abs(lx - l0) + std::abs(ly - l0) > 110.0) ++high_grad;
                ++total;
            }
        }
        return total > 0 ? static_cast<double>(high_grad) / static_cast<double>(total) : 0.0;
    };

    const double bottom_outer = edge_density(w / 10u, w - w / 10u, y_outer_start, h);
    const double bottom_inner = edge_density(w / 10u, w - w / 10u, y_safe_start, y_outer_start);
    const double left_outer   = edge_density(0, x_left_end, h / 10u, h - h / 10u);
    const double right_outer  = edge_density(x_right_start, w, h / 10u, h - h / 10u);

    // Trigger only when sharp text-like edges appear aggressively inside the outermost 3% margin
    // AND significantly exceed normal natural background texture.
    const bool bottom_hit = (bottom_outer > 0.14 && bottom_outer > bottom_inner * 1.35);
    const bool side_hit   = (left_outer > 0.18 && right_outer > 0.18);
    return bottom_hit || side_hit;
}

// Detects a compact horizontal subtitle stroke band inside the lower frame [15%..85% W, 58%..94% H]
// and returns its normalized center Y in [0..1] for vertical-jump tracking across consecutive speech cues.
std::optional<double> detect_bottom_subtitle_band_y(const std::vector<uint8_t>& luma, uint32_t w, uint32_t h) {
    if (luma.size() < static_cast<size_t>(w) * h || w < 40 || h < 40) return std::nullopt;
    const uint32_t x0 = static_cast<uint32_t>(std::floor(w * 0.15));
    const uint32_t x1 = static_cast<uint32_t>(std::ceil(w * 0.85));
    const uint32_t y0 = static_cast<uint32_t>(std::floor(h * 0.58));
    const uint32_t y1 = static_cast<uint32_t>(std::floor(h * 0.94));
    const uint32_t span_x = (x1 > x0 + 2u) ? (x1 - x0 - 1u) : 1u;

    uint32_t active_rows = 0;
    uint32_t min_active_y = h;
    uint32_t max_active_y = 0;
    double weighted_y_sum = 0.0;
    double weight_sum = 0.0;

    for (uint32_t y = y0; y < y1; ++y) {
        const uint8_t* row = luma.data() + static_cast<size_t>(y) * w;
        uint32_t stroke_hits = 0;
        for (uint32_t x = x0; x + 1u < x1; ++x) {
            const int l0 = row[x];
            const int l1 = row[x + 1u];
            if (std::abs(l1 - l0) > 75 && std::max(l0, l1) >= 195) {
                ++stroke_hits;
            }
        }
        const double density = static_cast<double>(stroke_hits) / static_cast<double>(span_x);
        if (density >= 0.055) {
            ++active_rows;
            if (y < min_active_y) min_active_y = y;
            if (y > max_active_y) max_active_y = y;
            const double w_row = static_cast<double>(stroke_hits);
            weighted_y_sum += (static_cast<double>(y) + 0.5) * w_row;
            weight_sum += w_row;
        }
    }

    if (active_rows < 2u || active_rows > 18u || weight_sum <= 0.0) return std::nullopt;
    if (max_active_y > min_active_y && (max_active_y - min_active_y) > 22u) return std::nullopt;
    return (weighted_y_sum / weight_sum) / static_cast<double>(h);
}

bool segment_heavily_covered_by_freezes(const ExportQaSegment& seg, const std::vector<ExportQaSegment>& freezes) {
    if (seg.duration <= 1e-6) return false;
    double covered = 0.0;
    for (const auto& fz : freezes) {
        const double ov_s = std::max(seg.start, fz.start);
        const double ov_e = std::min(seg.end, fz.end);
        if (ov_e > ov_s) covered += (ov_e - ov_s);
    }
    return covered >= seg.duration * 0.80;
}

} // namespace

ExportQaReport verify_export_qa_file(const ExportQaOptions& opts) {
    ExportQaReport rep;
    rep.path = opts.path;
    if (opts.path.empty()) {
        rep.error = "path is required.";
        return rep;
    }

    std::error_code ec;
    const fs::path fp = utf8_to_path(opts.path);
    if (!fs::exists(fp, ec) || !fs::is_regular_file(fp, ec)) {
        rep.error = "Export file not found: " + opts.path;
        return rep;
    }
    rep.file_bytes = fs::file_size(fp, ec);

    // 1. Fast probe container metadata.
    const auto probed = probe_media_file(opts.path);
    if (!probed.ok) {
        rep.error = "Failed to probe export file: " + probed.error;
        return rep;
    }
    rep.width = probed.asset.width;
    rep.height = probed.asset.height;
    rep.fps = probed.asset.fps;
    rep.duration_sec = probed.asset.duration;
    rep.video_codec = probed.video_codec;
    rep.audio_codec = probed.audio_codec;
    rep.has_video = (probed.asset.kind == MediaKind::Video || probed.asset.kind == MediaKind::Image);
    rep.has_audio = (probed.asset.has_audio || probed.asset.kind == MediaKind::Audio);

    if (opts.expected_width.has_value() && rep.has_video && rep.width != *opts.expected_width) {
        rep.issues.push_back({"error", "PARAM_MISMATCH",
            "Width mismatch: expected " + std::to_string(*opts.expected_width) + ", got " + std::to_string(rep.width) + ".", -1.0});
    }
    if (opts.expected_height.has_value() && rep.has_video && rep.height != *opts.expected_height) {
        rep.issues.push_back({"error", "PARAM_MISMATCH",
            "Height mismatch: expected " + std::to_string(*opts.expected_height) + ", got " + std::to_string(rep.height) + ".", -1.0});
    }
    if (opts.expected_fps.has_value() && rep.has_video && std::abs(rep.fps - *opts.expected_fps) > 0.25) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "FPS mismatch: expected " << *opts.expected_fps << ", got " << rep.fps << ".";
        rep.issues.push_back({"warning", "PARAM_MISMATCH", oss.str(), -1.0});
    }

    // 2. Single-pass FFmpeg video decode scan (black frames, freeze segments, 5% safe-area text edges).
    if (rep.has_video && probed.asset.kind == MediaKind::Video && rep.duration_sec > 0.05) {
        struct FmtGuard { AVFormatContext* p = nullptr; ~FmtGuard() { if (p) avformat_close_input(&p); } } fmt_g;
        struct CtxGuard { AVCodecContext* p = nullptr; ~CtxGuard() { if (p) avcodec_free_context(&p); } } ctx_g;
        struct SwsGuard { SwsContext* p = nullptr; ~SwsGuard() { if (p) sws_freeContext(p); } } sws_g;
        struct PktGuard { AVPacket* p = nullptr; ~PktGuard() { if (p) av_packet_free(&p); } } pkt_g;
        struct FrmGuard { AVFrame* p = nullptr; ~FrmGuard() { if (p) av_frame_free(&p); } } frm_g;

        if (avformat_open_input(&fmt_g.p, opts.path.c_str(), nullptr, nullptr) >= 0 && fmt_g.p) {
            if (avformat_find_stream_info(fmt_g.p, nullptr) >= 0) {
                const int v_idx = av_find_best_stream(fmt_g.p, AVMEDIA_TYPE_VIDEO, -1, -1, nullptr, 0);
                if (v_idx >= 0) {
                    AVStream* vs = fmt_g.p->streams[v_idx];
                    const AVCodec* dec = avcodec_find_decoder(vs->codecpar->codec_id);
                    ctx_g.p = dec ? avcodec_alloc_context3(dec) : nullptr;
                    if (ctx_g.p && avcodec_parameters_to_context(ctx_g.p, vs->codecpar) >= 0 &&
                        avcodec_open2(ctx_g.p, dec, nullptr) >= 0) {
                        pkt_g.p = av_packet_alloc();
                        frm_g.p = av_frame_alloc();
                        if (pkt_g.p && frm_g.p) {
                            constexpr uint32_t kAnaW = 160;
                            constexpr uint32_t kAnaH = 90;
                            int sws_w = 0, sws_h = 0;
                            AVPixelFormat sws_fmt = AV_PIX_FMT_NONE;
                            std::vector<uint8_t> rgba(static_cast<size_t>(kAnaW) * kAnaH * 4u, 0);
                            std::vector<uint8_t> prev_luma;
                            std::vector<uint8_t> cur_luma(static_cast<size_t>(kAnaW) * kAnaH, 0);

                            const double tb = av_q2d(vs->time_base);
                            const double start_offset_sec = (vs->start_time != AV_NOPTS_VALUE)
                                ? (static_cast<double>(vs->start_time) * tb)
                                : ((fmt_g.p->start_time != AV_NOPTS_VALUE)
                                    ? (static_cast<double>(fmt_g.p->start_time) / static_cast<double>(AV_TIME_BASE))
                                    : 0.0);

                            const double target_sample_step = std::max(0.08, rep.duration_sec / 240.0);
                            double next_sample_t = 0.0;
                            double prev_sample_t = -1.0;

                            bool in_black = false;
                            double black_start = 0.0;
                            double last_black_t = 0.0;

                            bool in_freeze = false;
                            double freeze_start = 0.0;
                            double last_freeze_t = 0.0;

                            bool in_static = false;
                            double static_start = 0.0;
                            double last_static_t = 0.0;

                            bool in_overexp = false;
                            double overexp_start = 0.0;
                            double last_overexp_t = 0.0;

                            double prev_mean_l = -1.0;
                            double prev_sub_y = -1.0;
                            double prev_sub_t = -1.0;
                            double last_jump_t = -10.0;

                            auto process_frame = [&](AVFrame* f) {
                                if (!f || f->width <= 0 || f->height <= 0) return;
                                const int64_t best_ts = (f->best_effort_timestamp != AV_NOPTS_VALUE) ? f->best_effort_timestamp : f->pts;
                                const double t = (best_ts != AV_NOPTS_VALUE)
                                    ? std::max(0.0, static_cast<double>(best_ts) * tb - start_offset_sec)
                                    : static_cast<double>(rep.sampled_frames) * target_sample_step;
                                if (rep.sampled_frames > 0 && t + 1e-4 < next_sample_t) return;
                                next_sample_t = t + target_sample_step;

                                const auto cur_fmt = static_cast<AVPixelFormat>(f->format);
                                if (!sws_g.p || sws_w != f->width || sws_h != f->height || sws_fmt != cur_fmt) {
                                    if (sws_g.p) { sws_freeContext(sws_g.p); sws_g.p = nullptr; }
                                    sws_g.p = sws_getContext(f->width, f->height, cur_fmt,
                                                             static_cast<int>(kAnaW), static_cast<int>(kAnaH), AV_PIX_FMT_RGBA,
                                                             SWS_BILINEAR, nullptr, nullptr, nullptr);
                                    sws_w = f->width;
                                    sws_h = f->height;
                                    sws_fmt = cur_fmt;
                                }
                                if (!sws_g.p) return;
                                uint8_t* dst_data[1] = {rgba.data()};
                                int dst_linesize[1] = {static_cast<int>(kAnaW * 4u)};
                                sws_scale(sws_g.p, f->data, f->linesize, 0, f->height, dst_data, dst_linesize);

                                ++rep.sampled_frames;
                                double luma_sum = 0.0;
                                std::array<uint32_t, 256> hist{};
                                for (size_t i = 0; i < static_cast<size_t>(kAnaW) * kAnaH; ++i) {
                                    const double l = compute_luma_u8(rgba[i * 4u], rgba[i * 4u + 1u], rgba[i * 4u + 2u]);
                                    const uint8_t lu = static_cast<uint8_t>(std::clamp(static_cast<int>(std::lround(l)), 0, 255));
                                    cur_luma[i] = lu;
                                    luma_sum += l;
                                    ++hist[lu];
                                }
                                const double mean_l = luma_sum / static_cast<double>(kAnaW * kAnaH);
                                uint64_t acc = 0;
                                const uint64_t p95_target = (static_cast<uint64_t>(kAnaW) * kAnaH * 95u) / 100u;
                                int p95_l = 0;
                                for (int b = 0; b < 256; ++b) {
                                    acc += hist[static_cast<size_t>(b)];
                                    if (acc >= p95_target) { p95_l = b; break; }
                                }

                                uint64_t blown_px = 0;
                                for (int b = 245; b < 256; ++b) blown_px += hist[static_cast<size_t>(b)];
                                const double blown_pct = 100.0 * static_cast<double>(blown_px) / static_cast<double>(kAnaW * kAnaH);
                                if (blown_pct > rep.peak_overexposure_pct) rep.peak_overexposure_pct = blown_pct;
                                if (opts.overexposure_luma_pct > 0.0) {
                                    if (blown_pct >= opts.overexposure_luma_pct) {
                                        ++rep.overexposed_frames;
                                        if (!in_overexp) { in_overexp = true; overexp_start = t; }
                                        last_overexp_t = t;
                                    } else if (in_overexp) {
                                        const double o_end = std::min(rep.duration_sec, t);
                                        if (o_end - overexp_start >= 0.25) {
                                            rep.overexposed_segments.push_back({overexp_start, o_end, o_end - overexp_start});
                                        }
                                        in_overexp = false;
                                    }
                                }

                                const bool is_black = (mean_l < 10.0 && p95_l < 20);
                                if (is_black) {
                                    ++rep.black_frames;
                                    if (!in_black) { in_black = true; black_start = t; }
                                    last_black_t = t;
                                } else if (in_black) {
                                    const double b_end = std::min(rep.duration_sec, t);
                                    if (b_end - black_start >= 0.15) {
                                        rep.black_segments.push_back({black_start, b_end, b_end - black_start});
                                    }
                                    in_black = false;
                                }

                                double mad = 0.0;
                                bool has_mad = false;
                                if (!is_black && !prev_luma.empty() && prev_sample_t >= 0.0) {
                                    double diff_sum = 0.0;
                                    for (size_t i = 0; i < cur_luma.size(); ++i) {
                                        diff_sum += std::abs(static_cast<int>(cur_luma[i]) - static_cast<int>(prev_luma[i]));
                                    }
                                    mad = diff_sum / static_cast<double>(cur_luma.size());
                                    has_mad = true;
                                    if (mad < 1.0) {
                                        if (!in_freeze) { in_freeze = true; freeze_start = prev_sample_t; }
                                        last_freeze_t = t;
                                    } else if (in_freeze) {
                                        if (last_freeze_t - freeze_start >= 1.5) {
                                            rep.freeze_segments.push_back({freeze_start, last_freeze_t, last_freeze_t - freeze_start});
                                        }
                                        in_freeze = false;
                                    }

                                    if (opts.max_static_shot_sec > 0.0) {
                                        const double luma_delta = (prev_mean_l >= 0.0) ? std::abs(mean_l - prev_mean_l) : 0.0;
                                        if (mad < 6.5 && luma_delta < 10.0) {
                                            if (!in_static) { in_static = true; static_start = prev_sample_t; }
                                            last_static_t = t;
                                        } else if (in_static) {
                                            if (last_static_t - static_start > opts.max_static_shot_sec) {
                                                rep.static_shot_segments.push_back({static_start, last_static_t, last_static_t - static_start});
                                            }
                                            in_static = false;
                                        }
                                    }
                                } else if (is_black) {
                                    if (in_static && (last_static_t - static_start > opts.max_static_shot_sec) && opts.max_static_shot_sec > 0.0) {
                                        rep.static_shot_segments.push_back({static_start, last_static_t, last_static_t - static_start});
                                    }
                                    in_static = false;
                                }

                                if (!is_black && opts.subtitle_jump_ratio > 0.0) {
                                    const auto sub_y = detect_bottom_subtitle_band_y(cur_luma, kAnaW, kAnaH);
                                    if (sub_y.has_value()) {
                                        if (prev_sub_y >= 0.0 && prev_sub_t >= 0.0 && (t - prev_sub_t) <= 1.2 &&
                                            (!has_mad || mad < 22.0)) {
                                            const double dy = std::abs(*sub_y - prev_sub_y);
                                            if (dy >= opts.subtitle_jump_ratio && (t - last_jump_t) >= 0.25) {
                                                ExportQaSubtitleJump jmp;
                                                jmp.time_sec = t;
                                                jmp.prev_y_norm = prev_sub_y;
                                                jmp.cur_y_norm = *sub_y;
                                                jmp.delta_y_norm = dy;
                                                jmp.delta_px = static_cast<int>(std::lround(dy * static_cast<double>(std::max(1, rep.height))));
                                                rep.subtitle_y_jumps.push_back(jmp);
                                                last_jump_t = t;
                                            }
                                        }
                                        prev_sub_y = *sub_y;
                                        prev_sub_t = t;
                                    }
                                }

                                if (!is_black && detect_edge_safe_violation_rgba(rgba.data(), kAnaW, kAnaH)) {
                                    ++rep.edge_safe_violations;
                                }

                                prev_luma = cur_luma;
                                prev_sample_t = t;
                                prev_mean_l = mean_l;
                            };

                            while (av_read_frame(fmt_g.p, pkt_g.p) >= 0) {
                                if (pkt_g.p->stream_index == v_idx) {
                                    if (avcodec_send_packet(ctx_g.p, pkt_g.p) >= 0) {
                                        while (avcodec_receive_frame(ctx_g.p, frm_g.p) >= 0) {
                                            process_frame(frm_g.p);
                                            av_frame_unref(frm_g.p);
                                        }
                                    }
                                }
                                av_packet_unref(pkt_g.p);
                            }
                            avcodec_send_packet(ctx_g.p, nullptr);
                            while (avcodec_receive_frame(ctx_g.p, frm_g.p) >= 0) {
                                process_frame(frm_g.p);
                                av_frame_unref(frm_g.p);
                            }

                            if (in_black) {
                                const double b_end = std::min(rep.duration_sec, last_black_t + target_sample_step);
                                if (b_end - black_start >= 0.15) {
                                    rep.black_segments.push_back({black_start, b_end, b_end - black_start});
                                }
                            }
                            if (in_freeze && (last_freeze_t - freeze_start >= 1.5)) {
                                rep.freeze_segments.push_back({freeze_start, last_freeze_t, last_freeze_t - freeze_start});
                            }
                            if (opts.max_static_shot_sec > 0.0 && in_static && (last_static_t - static_start > opts.max_static_shot_sec)) {
                                rep.static_shot_segments.push_back({static_start, last_static_t, last_static_t - static_start});
                            }
                            if (opts.overexposure_luma_pct > 0.0 && in_overexp) {
                                const double o_end = std::min(rep.duration_sec, last_overexp_t + target_sample_step);
                                if (o_end - overexp_start >= 0.25) {
                                    rep.overexposed_segments.push_back({overexp_start, o_end, o_end - overexp_start});
                                }
                            }
                            if (!rep.static_shot_segments.empty() && !rep.freeze_segments.empty()) {
                                rep.static_shot_segments.erase(
                                    std::remove_if(rep.static_shot_segments.begin(), rep.static_shot_segments.end(),
                                        [&](const ExportQaSegment& s) { return segment_heavily_covered_by_freezes(s, rep.freeze_segments); }),
                                    rep.static_shot_segments.end());
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Single-pass audio loudness (BS.1770-4), true-peak clipping (> -0.3 dBTP) & silent segment scan.
    if (rep.has_audio) {
        const auto pcm = decode_audio_48k_stereo(opts.path, 900.0);
        const size_t frames = pcm.size() / 2u;
        if (frames > 0) {
            const auto lu = measure_loudness_bs1770(pcm.data(), frames);
            if (lu.valid) {
                rep.integrated_lufs = lu.lufs;
                rep.true_peak_dbtp = lu.true_peak_dbtp;
                if (lu.true_peak_dbtp > -0.3) {
                    rep.clipping_detected = true;
                    std::ostringstream oss;
                    oss << std::fixed << std::setprecision(2)
                        << "True-peak clipping detected (" << lu.true_peak_dbtp << " dBTP > -0.30 dBTP).";
                    rep.issues.push_back({"error", "AUDIO_CLIPPING", oss.str(), -1.0});
                }
                if (opts.target_lufs.has_value() && std::abs(lu.lufs - *opts.target_lufs) > 2.0) {
                    std::ostringstream oss;
                    oss << std::fixed << std::setprecision(2)
                        << "Integrated loudness (" << lu.lufs << " LUFS) deviates from target ("
                        << *opts.target_lufs << " LUFS) by > 2.0 LU.";
                    rep.issues.push_back({"warning", "LOUDNESS_DEVIATION", oss.str(), -1.0});
                }
            }

            // Scan 50ms windows for continuous silence (< -50 dBFS for >= 1.2s).
            constexpr size_t kWin = 2400; // 50ms at 48kHz
            bool in_sil = false;
            double sil_s = 0.0;
            for (size_t pos = 0; pos + kWin <= frames; pos += kWin) {
                double sq = 0.0;
                for (size_t i = pos; i < pos + kWin; ++i) {
                    const double l = pcm[i * 2u], r = pcm[i * 2u + 1u];
                    sq += 0.5 * (l * l + r * r);
                }
                const double rms = std::sqrt(sq / static_cast<double>(kWin));
                const double db = 20.0 * std::log10(std::max(rms, 1e-7));
                const double t = static_cast<double>(pos) / 48000.0;
                if (db < -50.0) {
                    if (!in_sil) { in_sil = true; sil_s = t; }
                } else if (in_sil) {
                    if (t - sil_s >= 1.2) rep.silent_segments.push_back({sil_s, t, t - sil_s});
                    in_sil = false;
                }
            }
            if (in_sil) {
                const double end_t = static_cast<double>(frames) / 48000.0;
                if (end_t - sil_s >= 1.2) rep.silent_segments.push_back({sil_s, end_t, end_t - sil_s});
            }
        }
    }

    // 4. Populate video/silence diagnostic issues & compute final QA score (0..100).
    for (const auto& bs : rep.black_segments) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Black frames detected from " << bs.start << "s to " << bs.end << "s (" << bs.duration << "s).";
        rep.issues.push_back({bs.duration >= 0.5 ? "error" : "warning", "BLACK_FRAMES", oss.str(), bs.start});
    }
    for (const auto& fs_seg : rep.freeze_segments) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Frozen/static video detected from " << fs_seg.start << "s to " << fs_seg.end << "s (" << fs_seg.duration << "s).";
        rep.issues.push_back({"warning", "FREEZE_FRAMES", oss.str(), fs_seg.start});
    }
    for (const auto& st_seg : rep.static_shot_segments) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Stale static shot > " << opts.max_static_shot_sec
            << "s detected from " << st_seg.start << "s to " << st_seg.end << "s (" << st_seg.duration << "s).";
        rep.issues.push_back({"warning", "STATIC_SHOT_TOO_LONG", oss.str(), st_seg.start});
    }
    for (const auto& ox_seg : rep.overexposed_segments) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Overexposed highlight clipping (>= " << opts.overexposure_luma_pct
            << "% luma >= 245, peak " << rep.peak_overexposure_pct << "%) from "
            << ox_seg.start << "s to " << ox_seg.end << "s (" << ox_seg.duration << "s).";
        rep.issues.push_back({"warning", "OVEREXPOSED_FRAMES", oss.str(), ox_seg.start});
    }
    for (const auto& sj : rep.subtitle_y_jumps) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Subtitle vertical Y jump at " << sj.time_sec
            << "s (" << sj.prev_y_norm << " -> " << sj.cur_y_norm << ", delta ~" << sj.delta_px << "px).";
        rep.issues.push_back({"warning", "SUBTITLE_Y_JUMP", oss.str(), sj.time_sec});
    }
    for (const auto& ss : rep.silent_segments) {
        std::ostringstream oss;
        oss << std::fixed << std::setprecision(2) << "Prolonged audio silence (< -50 dBFS) from " << ss.start << "s to " << ss.end << "s (" << ss.duration << "s).";
        rep.issues.push_back({ss.duration >= 2.5 ? "error" : "warning", "AUDIO_SILENCE", oss.str(), ss.start});
    }
    if (rep.edge_safe_violations >= 2) {
        rep.issues.push_back({"warning", "EDGE_SAFE_TEXT",
            "High-contrast text/graphics detected crowding the outermost 5% safe margin on " +
            std::to_string(rep.edge_safe_violations) + " sampled frame(s).", -1.0});
    }

    int score = 100;
    int err_cnt = 0;
    for (const auto& iss : rep.issues) {
        if (iss.severity == "error") { score -= 25; ++err_cnt; }
        else if (iss.severity == "warning") { score -= 10; }
    }
    rep.score = std::clamp(score, 0, 100);
    rep.passed = (rep.score >= 70 && err_cnt == 0);
    rep.ok = true;

    // 5. Optional before/after cut contact sheet frame extraction.
    if (opts.include_cut_contact_sheet && rep.has_video && !opts.cut_times.empty()) {
        VideoDecoderStream dec;
        if (dec.open(opts.path, 320, false)) {
            const size_t limit = std::min<size_t>(opts.cut_times.size(), 6u);
            for (size_t i = 0; i < limit; ++i) {
                const double ct = std::clamp(opts.cut_times[i], 0.0, rep.duration_sec);
                const double tb = std::max(0.0, ct - 0.12);
                const double ta = std::min(std::max(0.0, rep.duration_sec - 0.04), ct + 0.12);
                ExportQaCutPairFrame pair;
                pair.cut_time = ct;
                pair.before_time = tb;
                pair.after_time = ta;
                if (dec.decode_at(tb, pair.before_frame) && dec.decode_at(ta, pair.after_frame)) {
                    rep.cut_pairs.push_back(std::move(pair));
                }
            }
            dec.close();
        }
    }

    return rep;
}

} // namespace directcut
