// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/proxy_manager.hpp"
#include "directcut/media_engine.hpp"
#include "directcut/room_io.hpp"

#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <filesystem>
#include <mutex>
#include <thread>
#include <unordered_map>
#include <unordered_set>

#ifdef _WIN32
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#else
#include <unistd.h>
#endif

extern "C" {
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/display.h>
#include <libavutil/mathematics.h>
#include <libavutil/opt.h>
#include <libswscale/swscale.h>
}

namespace fs = std::filesystem;

namespace directcut {

namespace {

uint32_t proxy_even_dim(uint32_t v) {
    return std::max<uint32_t>(16u, (v / 2u) * 2u);
}

int get_stream_cw_rotation(const AVCodecParameters* vp) {
    if (!vp) return 0;
    if (const AVPacketSideData* sd = av_packet_side_data_get(
            vp->coded_side_data, vp->nb_coded_side_data, AV_PKT_DATA_DISPLAYMATRIX)) {
        if (sd->size >= 9 * sizeof(int32_t)) {
            const double rot = -av_display_rotation_get(reinterpret_cast<const int32_t*>(sd->data));
            int deg = static_cast<int>(std::lround(rot / 90.0)) * 90 % 360;
            if (deg < 0) deg += 360;
            return deg;
        }
    }
    return 0;
}

void rotate_rgba_simple(
    const uint8_t* src,
    uint32_t sw,
    uint32_t sh,
    int deg,
    std::vector<uint8_t>& dst,
    uint32_t& dw,
    uint32_t& dh
) {
    if (deg == 90) {
        dw = sh;
        dh = sw;
        dst.resize(static_cast<size_t>(dw) * dh * 4u);
        for (uint32_t y = 0; y < dh; ++y) {
            for (uint32_t x = 0; x < dw; ++x) {
                const uint32_t sx = y;
                const uint32_t sy = sh - 1u - x;
                std::memcpy(&dst[(static_cast<size_t>(y) * dw + x) * 4u],
                            &src[(static_cast<size_t>(sy) * sw + sx) * 4u], 4u);
            }
        }
    } else if (deg == 270) {
        dw = sh;
        dh = sw;
        dst.resize(static_cast<size_t>(dw) * dh * 4u);
        for (uint32_t y = 0; y < dh; ++y) {
            for (uint32_t x = 0; x < dw; ++x) {
                const uint32_t sx = sw - 1u - y;
                const uint32_t sy = x;
                std::memcpy(&dst[(static_cast<size_t>(y) * dw + x) * 4u],
                            &src[(static_cast<size_t>(sy) * sw + sx) * 4u], 4u);
            }
        }
    } else if (deg == 180) {
        dw = sw;
        dh = sh;
        dst.resize(static_cast<size_t>(dw) * dh * 4u);
        for (uint32_t y = 0; y < dh; ++y) {
            for (uint32_t x = 0; x < dw; ++x) {
                const uint32_t sx = sw - 1u - x;
                const uint32_t sy = sh - 1u - y;
                std::memcpy(&dst[(static_cast<size_t>(y) * dw + x) * 4u],
                            &src[(static_cast<size_t>(sy) * sw + sx) * 4u], 4u);
            }
        }
    }
}

class ScopedLowThreadPriority {
public:
    explicit ScopedLowThreadPriority(bool enable) : enabled_(enable) {
        if (!enabled_) return;
#ifdef _WIN32
        prev_prio_ = GetThreadPriority(GetCurrentThread());
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
#endif
    }
    ~ScopedLowThreadPriority() {
        if (!enabled_) return;
#ifdef _WIN32
        if (prev_prio_ != THREAD_PRIORITY_ERROR_RETURN) {
            SetThreadPriority(GetCurrentThread(), prev_prio_);
        }
#endif
    }

    ScopedLowThreadPriority(const ScopedLowThreadPriority&) = delete;
    ScopedLowThreadPriority& operator=(const ScopedLowThreadPriority&) = delete;

private:
    bool enabled_ = false;
#ifdef _WIN32
    int prev_prio_ = THREAD_PRIORITY_ERROR_RETURN;
#endif
};

AVCodecContext* open_proxy_all_intra_encoder(
    uint32_t width,
    uint32_t height,
    AVRational fr,
    bool global_header,
    std::string& out_enc_name
) {
    struct Cand {
        const char* name;
        AVPixelFormat pix_fmt;
    };
    static constexpr Cand kCands[] = {
        {"h264_nvenc", AV_PIX_FMT_YUV420P},
        {"h264_qsv",   AV_PIX_FMT_YUV420P},
        {"h264_amf",   AV_PIX_FMT_YUV420P},
        {"h264_mf",    AV_PIX_FMT_YUV420P},
        {"libopenh264", AV_PIX_FMT_YUV420P},
        {"mpeg4",      AV_PIX_FMT_YUV420P},
    };
    const double fps_d = std::clamp(av_q2d(fr), 1.0, 240.0);
    // All-Intra proxy target bitrate: crisp scrub frames with very fast disk read.
    const int64_t target_bps = std::clamp<int64_t>(
        static_cast<int64_t>(static_cast<double>(width) * height * std::min(fps_d, 60.0) * 0.25),
        1200000LL,
        18000000LL
    );

    for (const auto& c : kCands) {
        const AVCodec* enc = avcodec_find_encoder_by_name(c.name);
        if (!enc) continue;
        AVCodecContext* ctx = avcodec_alloc_context3(enc);
        if (!ctx) continue;

        ctx->width = static_cast<int>(width);
        ctx->height = static_cast<int>(height);
        ctx->framerate = fr;
        ctx->time_base = av_inv_q(fr);
        ctx->gop_size = 1; // Strict All-Intra for zero-seek scrubbing
        ctx->keyint_min = 1;
        ctx->max_b_frames = 0;
        ctx->pix_fmt = c.pix_fmt;
        ctx->bit_rate = target_bps;
        ctx->color_range = AVCOL_RANGE_MPEG;
        ctx->color_primaries = AVCOL_PRI_BT709;
        ctx->colorspace = AVCOL_SPC_BT709;
        ctx->color_trc = AVCOL_TRC_BT709;
        ctx->thread_count = 0;
        if (global_header) ctx->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;

        if (std::strstr(c.name, "nvenc") != nullptr) {
            av_opt_set(ctx->priv_data, "preset", "p2", 0);
            av_opt_set(ctx->priv_data, "rc", "vbr", 0);
        }

        if (avcodec_open2(ctx, enc, nullptr) >= 0) {
            out_enc_name = c.name;
            return ctx;
        }
        avcodec_free_context(&ctx);
    }
    return nullptr;
}

bool write_proxy_packets(AVFormatContext* fmt, AVCodecContext* ctx, AVStream* st, AVPacket* pkt) {
    while (true) {
        const int ret = avcodec_receive_packet(ctx, pkt);
        if (ret == AVERROR(EAGAIN) || ret == AVERROR_EOF) return true;
        if (ret < 0) return false;
        av_packet_rescale_ts(pkt, ctx->time_base, st->time_base);
        pkt->stream_index = st->index;
        const int wret = av_interleaved_write_frame(fmt, pkt);
        av_packet_unref(pkt);
        if (wret < 0) return false;
    }
}

struct ProxyJob {
    std::string asset_path;
    ProxyBuildOptions opts;
};

struct ProxyRegistry {
    std::mutex mu;
    std::condition_variable cv;
    std::condition_variable idle_cv;
    std::unordered_map<std::string, ProxyStatus> statuses;
    std::deque<ProxyJob> queue;
    std::unordered_set<std::string> queued_keys;
    size_t active_workers = 0;
    bool worker_started = false;

    static ProxyRegistry& instance() {
        // Immortal singleton avoids thread join deadlocks during process teardown.
        static ProxyRegistry* reg = new ProxyRegistry();
        return *reg;
    }

    void update_status(const std::string& key, const ProxyStatus& st) {
        std::lock_guard<std::mutex> lk(mu);
        statuses[key] = st;
    }

    void ensure_worker_locked() {
        if (worker_started) return;
        worker_started = true;
        std::thread([this]() { worker_loop(); }).detach();
    }

    void worker_loop() {
        for (;;) {
            ProxyJob job;
            std::string key;
            {
                std::unique_lock<std::mutex> lk(mu);
                cv.wait(lk, [this]() { return !queue.empty(); });
                job = std::move(queue.front());
                queue.pop_front();
                key = media_file_stamp_key(job.asset_path);
                ++active_workers;
            }

            // Always run async proxy builds at low priority and yield to active playback.
            ProxyBuildOptions eff_opts = job.opts;
            eff_opts.low_priority = true;
            build_proxy(job.asset_path, eff_opts);

            {
                std::lock_guard<std::mutex> lk(mu);
                queued_keys.erase(key);
                if (active_workers > 0) --active_workers;
                if (queue.empty() && active_workers == 0) {
                    idle_cv.notify_all();
                }
            }
        }
    }
};

bool is_proxy_file_itself(const std::string& path) {
    constexpr std::string_view kSuffix = ".proxy.mp4";
    if (path.size() < kSuffix.size()) return false;
    return path.compare(path.size() - kSuffix.size(), kSuffix.size(), kSuffix) == 0;
}

} // namespace

std::string proxy_cache_dir() {
    const fs::path dir = utf8_to_path(media_cache_root()) / "proxies";
    std::error_code ec;
    fs::create_directories(dir, ec);
    return path_to_generic_utf8(dir);
}

std::string proxy_path_for(const std::string& asset_path) {
    if (asset_path.empty()) return {};
    const std::string key = media_file_stamp_key(asset_path);
    const fs::path p = utf8_to_path(proxy_cache_dir()) / (key + ".proxy.mp4");
    return path_to_generic_utf8(p);
}

ProxyStatus build_proxy(const std::string& asset_path, const ProxyBuildOptions& opts) {
    ProxyStatus st;
    st.asset_path = asset_path;
    st.stamp_key = media_file_stamp_key(asset_path);
    st.proxy_path = proxy_path_for(asset_path);

    if (asset_path.empty() || is_proxy_file_itself(asset_path)) {
        st.state = ProxyState::Failed;
        st.error = "Invalid source asset path for proxy generation.";
        return st;
    }

    std::error_code ec;
    const fs::path src_p = utf8_to_path(asset_path);
    if (!fs::exists(src_p, ec) || !fs::is_regular_file(src_p, ec)) {
        st.state = ProxyState::Failed;
        st.error = "Source asset file does not exist.";
        ProxyRegistry::instance().update_status(st.stamp_key, st);
        return st;
    }

    const fs::path dst_p = utf8_to_path(st.proxy_path);
    if (!opts.force_rebuild && fs::exists(dst_p, ec) && fs::is_regular_file(dst_p, ec)) {
        const uint64_t sz = fs::file_size(dst_p, ec);
        if (!ec && sz > 0) {
            const MediaProbeResult pr = probe_media_file(st.proxy_path);
            if (pr.ok && pr.asset.width > 0 && pr.asset.height > 0) {
                st.state = ProxyState::Ready;
                st.progress = 1.0;
                st.proxy_width = static_cast<uint32_t>(pr.asset.width);
                st.proxy_height = static_cast<uint32_t>(pr.asset.height);
                st.file_bytes = sz;
                ProxyRegistry::instance().update_status(st.stamp_key, st);
                if (opts.on_progress) opts.on_progress(1.0);
                return st;
            }
        }
    }

    st.state = ProxyState::Building;
    st.progress = 0.0;
    ProxyRegistry::instance().update_status(st.stamp_key, st);

    auto permit = BlockingWork::shared().acquire();
    PlaybackGate::shared().wait_until_idle();
    ScopedLowThreadPriority prio_guard(opts.low_priority);

    auto fail_with = [&](const std::string& msg) -> ProxyStatus {
        st.state = ProxyState::Failed;
        st.error = msg;
        ProxyRegistry::instance().update_status(st.stamp_key, st);
        return st;
    };

    if (opts.cancel_flag && opts.cancel_flag->load(std::memory_order_acquire)) {
        return fail_with("Proxy build cancelled.");
    }

    AVFormatContext* in_fmt = nullptr;
    if (avformat_open_input(&in_fmt, asset_path.c_str(), nullptr, nullptr) < 0 || !in_fmt) {
        return fail_with("Failed to open source media file.");
    }
    struct InFmtGuard {
        AVFormatContext* f = nullptr;
        ~InFmtGuard() { if (f) avformat_close_input(&f); }
    } in_fmt_guard{in_fmt};

    if (avformat_find_stream_info(in_fmt, nullptr) < 0) {
        return fail_with("Failed to read source stream info.");
    }
    const int vs_idx = av_find_best_stream(in_fmt, AVMEDIA_TYPE_VIDEO, -1, -1, nullptr, 0);
    if (vs_idx < 0) {
        return fail_with("No video stream found in source asset.");
    }

    AVStream* in_vs = in_fmt->streams[vs_idx];
    const AVCodec* dec_codec = avcodec_find_decoder(in_vs->codecpar->codec_id);
    if (!dec_codec) {
        return fail_with("No suitable decoder found for source video stream.");
    }

    AVCodecContext* dec = avcodec_alloc_context3(dec_codec);
    if (!dec || avcodec_parameters_to_context(dec, in_vs->codecpar) < 0) {
        if (dec) avcodec_free_context(&dec);
        return fail_with("Failed to initialize video decoder context.");
    }
    dec->thread_count = 0;
    if (avcodec_open2(dec, dec_codec, nullptr) < 0) {
        avcodec_free_context(&dec);
        return fail_with("Failed to open video decoder.");
    }
    struct DecGuard {
        AVCodecContext* c = nullptr;
        ~DecGuard() { if (c) avcodec_free_context(&c); }
    } dec_guard{dec};

    const int rot_deg = get_stream_cw_rotation(in_vs->codecpar);
    const uint32_t raw_w = static_cast<uint32_t>(std::max(2, in_vs->codecpar->width));
    const uint32_t raw_h = static_cast<uint32_t>(std::max(2, in_vs->codecpar->height));
    const uint32_t disp_w = (rot_deg == 90 || rot_deg == 270) ? raw_h : raw_w;
    const uint32_t disp_h = (rot_deg == 90 || rot_deg == 270) ? raw_w : raw_h;

    const uint32_t max_cap = std::clamp<uint32_t>(opts.max_long_edge > 0 ? opts.max_long_edge : 960u, 64u, 960u);
    const double sf = std::clamp(opts.scale_factor > 0.0 ? opts.scale_factor : 0.25, 0.05, 1.0);
    const uint32_t disp_long = std::max(disp_w, disp_h);
    const uint32_t target_long = std::min<uint32_t>(
        max_cap,
        std::max<uint32_t>(64u, static_cast<uint32_t>(std::lround(static_cast<double>(disp_long) * sf)))
    );
    const double ratio = static_cast<double>(target_long) / static_cast<double>(std::max<uint32_t>(1u, disp_long));
    const uint32_t out_w = proxy_even_dim(static_cast<uint32_t>(std::lround(static_cast<double>(disp_w) * ratio)));
    const uint32_t out_h = proxy_even_dim(static_cast<uint32_t>(std::lround(static_cast<double>(disp_h) * ratio)));

    AVRational fr = (in_vs->avg_frame_rate.num > 0 && in_vs->avg_frame_rate.den > 0)
        ? in_vs->avg_frame_rate
        : ((in_vs->r_frame_rate.num > 0 && in_vs->r_frame_rate.den > 0) ? in_vs->r_frame_rate : AVRational{30, 1});
    const double fps_val = av_q2d(fr);
    if (!std::isfinite(fps_val) || fps_val < 1.0 || fps_val > 240.0) {
        fr = AVRational{30, 1};
    }

    static std::atomic<uint64_t> part_seq{0};
    const fs::path part_p = dst_p.parent_path() /
        utf8_to_path(dst_p.filename().string() + ".part." + std::to_string(part_seq.fetch_add(1, std::memory_order_relaxed)));
    const std::string part_utf8 = path_to_generic_utf8(part_p);
    struct PartCleanup {
        fs::path p;
        bool keep = false;
        ~PartCleanup() {
            if (!keep && !p.empty()) {
                std::error_code e;
                fs::remove(p, e);
            }
        }
    } part_cleanup{part_p, false};

    AVFormatContext* out_fmt = nullptr;
    if (avformat_alloc_output_context2(&out_fmt, nullptr, "mp4", part_utf8.c_str()) < 0 || !out_fmt) {
        return fail_with("Failed to allocate proxy MP4 output context.");
    }
    struct OutFmtGuard {
        AVFormatContext* f = nullptr;
        ~OutFmtGuard() {
            if (f) {
                if (f->pb) avio_closep(&f->pb);
                avformat_free_context(f);
            }
        }
    } out_fmt_guard{out_fmt};

    const bool global_hdr = (out_fmt->oformat->flags & AVFMT_GLOBALHEADER) != 0;
    std::string chosen_enc;
    AVCodecContext* enc = open_proxy_all_intra_encoder(out_w, out_h, fr, global_hdr, chosen_enc);
    if (!enc) {
        return fail_with("No usable H.264/MPEG4 encoder available for proxy generation.");
    }
    struct EncGuard {
        AVCodecContext* c = nullptr;
        ~EncGuard() { if (c) avcodec_free_context(&c); }
    } enc_guard{enc};

    AVStream* out_vs = avformat_new_stream(out_fmt, nullptr);
    if (!out_vs || avcodec_parameters_from_context(out_vs->codecpar, enc) < 0) {
        return fail_with("Failed to configure proxy output video stream.");
    }
    out_vs->time_base = enc->time_base;
    out_vs->avg_frame_rate = fr;
    out_vs->r_frame_rate = fr;

    if (avio_open(&out_fmt->pb, part_utf8.c_str(), AVIO_FLAG_WRITE) < 0) {
        return fail_with("Failed to open temporary proxy file for writing.");
    }

    AVDictionary* mux_opts = nullptr;
    av_dict_set(&mux_opts, "movflags", "+faststart", 0);
    if (avformat_write_header(out_fmt, &mux_opts) < 0) {
        av_dict_free(&mux_opts);
        return fail_with("Failed to write proxy MP4 header.");
    }
    av_dict_free(&mux_opts);

    AVFrame* in_frame = av_frame_alloc();
    AVFrame* out_frame = av_frame_alloc();
    AVPacket* in_pkt = av_packet_alloc();
    AVPacket* out_pkt = av_packet_alloc();
    out_frame->format = enc->pix_fmt;
    out_frame->width = static_cast<int>(out_w);
    out_frame->height = static_cast<int>(out_h);
    out_frame->color_range = enc->color_range;
    out_frame->color_primaries = enc->color_primaries;
    out_frame->colorspace = enc->colorspace;
    out_frame->color_trc = enc->color_trc;
    av_frame_get_buffer(out_frame, 32);

    struct FramePktGuard {
        AVFrame* f1;
        AVFrame* f2;
        AVPacket* p1;
        AVPacket* p2;
        SwsContext* s1 = nullptr;
        SwsContext* s2 = nullptr;
        ~FramePktGuard() {
            if (s1) sws_freeContext(s1);
            if (s2) sws_freeContext(s2);
            if (f1) av_frame_free(&f1);
            if (f2) av_frame_free(&f2);
            if (p1) av_packet_free(&p1);
            if (p2) av_packet_free(&p2);
        }
    } res_guard{in_frame, out_frame, in_pkt, out_pkt, nullptr, nullptr};

    const double est_dur = (in_fmt->duration != AV_NOPTS_VALUE && in_fmt->duration > 0)
        ? static_cast<double>(in_fmt->duration) / AV_TIME_BASE
        : 0.0;
    const uint64_t est_frames = est_dur > 0.0 ? std::max<uint64_t>(1, static_cast<uint64_t>(std::llround(est_dur * av_q2d(fr)))) : 0;

    AVPixelFormat last_pix_fmt = AV_PIX_FMT_NONE;
    int last_sw = 0, last_sh = 0;
    uint64_t frames_written = 0;
    bool aborted = false;
    std::vector<uint8_t> rgba_tmp;
    std::vector<uint8_t> rot_tmp;

    auto encode_decoded_frame = [&](AVFrame* src) -> bool {
        if (opts.cancel_flag && opts.cancel_flag->load(std::memory_order_acquire)) {
            aborted = true;
            return false;
        }
        if (PlaybackGate::shared().is_playing()) {
            std::this_thread::sleep_for(std::chrono::milliseconds(2));
        }
        const auto fmt_pix = static_cast<AVPixelFormat>(src->format);
        if (fmt_pix == AV_PIX_FMT_NONE || src->width <= 0 || src->height <= 0) return true;

        av_frame_make_writable(out_frame);
        if (rot_deg == 0) {
            if (!res_guard.s1 || last_pix_fmt != fmt_pix || last_sw != src->width || last_sh != src->height) {
                if (res_guard.s1) sws_freeContext(res_guard.s1);
                res_guard.s1 = sws_getContext(
                    src->width, src->height, fmt_pix,
                    static_cast<int>(out_w), static_cast<int>(out_h), enc->pix_fmt,
                    SWS_BILINEAR, nullptr, nullptr, nullptr
                );
                last_pix_fmt = fmt_pix;
                last_sw = src->width;
                last_sh = src->height;
            }
            if (!res_guard.s1) return false;
            sws_scale(res_guard.s1, src->data, src->linesize, 0, src->height, out_frame->data, out_frame->linesize);
        } else {
            // Rotated footage: scale to pre-rotated intermediate RGBA, rotate, then convert to YUV420P.
            const uint32_t pre_w = (rot_deg == 90 || rot_deg == 270) ? out_h : out_w;
            const uint32_t pre_h = (rot_deg == 90 || rot_deg == 270) ? out_w : out_h;
            if (!res_guard.s1 || last_pix_fmt != fmt_pix || last_sw != src->width || last_sh != src->height) {
                if (res_guard.s1) sws_freeContext(res_guard.s1);
                res_guard.s1 = sws_getContext(
                    src->width, src->height, fmt_pix,
                    static_cast<int>(pre_w), static_cast<int>(pre_h), AV_PIX_FMT_RGBA,
                    SWS_BILINEAR, nullptr, nullptr, nullptr
                );
                if (res_guard.s2) sws_freeContext(res_guard.s2);
                res_guard.s2 = sws_getContext(
                    static_cast<int>(out_w), static_cast<int>(out_h), AV_PIX_FMT_RGBA,
                    static_cast<int>(out_w), static_cast<int>(out_h), enc->pix_fmt,
                    SWS_POINT, nullptr, nullptr, nullptr
                );
                last_pix_fmt = fmt_pix;
                last_sw = src->width;
                last_sh = src->height;
            }
            if (!res_guard.s1 || !res_guard.s2) return false;
            rgba_tmp.resize(static_cast<size_t>(pre_w) * pre_h * 4u);
            uint8_t* rp[4] = {rgba_tmp.data(), nullptr, nullptr, nullptr};
            int rs[4] = {static_cast<int>(pre_w * 4u), 0, 0, 0};
            sws_scale(res_guard.s1, src->data, src->linesize, 0, src->height, rp, rs);
            uint32_t rw_out = 0, rh_out = 0;
            rotate_rgba_simple(rgba_tmp.data(), pre_w, pre_h, rot_deg, rot_tmp, rw_out, rh_out);
            const uint8_t* yp[4] = {rot_tmp.data(), nullptr, nullptr, nullptr};
            int ys[4] = {static_cast<int>(out_w * 4u), 0, 0, 0};
            sws_scale(res_guard.s2, yp, ys, 0, static_cast<int>(out_h), out_frame->data, out_frame->linesize);
        }

        out_frame->pts = static_cast<int64_t>(frames_written++);
        if (avcodec_send_frame(enc, out_frame) < 0) return false;
        if (!write_proxy_packets(out_fmt, enc, out_vs, out_pkt)) return false;

        if (est_frames > 0 && (frames_written % 16u == 0 || frames_written == est_frames)) {
            const double p = std::clamp(static_cast<double>(frames_written) / static_cast<double>(est_frames), 0.0, 0.98);
            st.progress = p;
            ProxyRegistry::instance().update_status(st.stamp_key, st);
            if (opts.on_progress) opts.on_progress(p);
        }
        return true;
    };

    while (!aborted && av_read_frame(in_fmt, in_pkt) >= 0) {
        if (in_pkt->stream_index == vs_idx) {
            if (avcodec_send_packet(dec, in_pkt) >= 0) {
                while (avcodec_receive_frame(dec, in_frame) >= 0) {
                    const bool ok = encode_decoded_frame(in_frame);
                    av_frame_unref(in_frame);
                    if (!ok) { aborted = true; break; }
                }
            }
        }
        av_packet_unref(in_pkt);
    }

    if (!aborted) {
        avcodec_send_packet(dec, nullptr);
        while (avcodec_receive_frame(dec, in_frame) >= 0) {
            const bool ok = encode_decoded_frame(in_frame);
            av_frame_unref(in_frame);
            if (!ok) { aborted = true; break; }
        }
    }

    if (aborted || frames_written == 0) {
        return fail_with(opts.cancel_flag && opts.cancel_flag->load(std::memory_order_acquire)
            ? "Proxy build cancelled."
            : "Proxy generation produced 0 frames.");
    }

    avcodec_send_frame(enc, nullptr);
    write_proxy_packets(out_fmt, enc, out_vs, out_pkt);
    if (av_write_trailer(out_fmt) < 0) {
        return fail_with("Failed to finalize proxy MP4 trailer.");
    }

    // Release FFmpeg handles before atomic rename on Windows.
    avio_closep(&out_fmt->pb);
    out_fmt_guard.f = nullptr;
    avformat_free_context(out_fmt);
    enc_guard.c = nullptr;
    avcodec_free_context(&enc);

    fs::remove(dst_p, ec);
    ec.clear();
    fs::rename(part_p, dst_p, ec);
    if (ec) {
        fs::copy_file(part_p, dst_p, fs::copy_options::overwrite_existing, ec);
        if (ec) {
            return fail_with("Failed to commit proxy file into cache directory.");
        }
        fs::remove(part_p, ec);
    }
    part_cleanup.keep = true;

    st.state = ProxyState::Ready;
    st.progress = 1.0;
    st.proxy_width = out_w;
    st.proxy_height = out_h;
    st.file_bytes = fs::file_size(dst_p, ec);
    st.error.clear();
    ProxyRegistry::instance().update_status(st.stamp_key, st);
    if (opts.on_progress) opts.on_progress(1.0);
    return st;
}

size_t build_project_proxies_async(const Project& project, const ProxyBuildOptions& opts) {
    auto& reg = ProxyRegistry::instance();
    size_t queued = 0;
    std::vector<ProxyJob> new_jobs;

    for (const auto& a : project.assets) {
        if (a.kind != MediaKind::Video) continue;
        const std::string& src = a.playable_path.value_or(a.path);
        if (src.empty() || is_proxy_file_itself(src)) continue;

        if (!opts.force_rebuild && !try_resolve_proxy_path(src, true).empty()) {
            continue;
        }
        const std::string key = media_file_stamp_key(src);
        std::lock_guard<std::mutex> lk(reg.mu);
        if (reg.queued_keys.count(key) > 0) continue;
        reg.queued_keys.insert(key);
        ProxyStatus pending;
        pending.asset_path = src;
        pending.proxy_path = proxy_path_for(src);
        pending.stamp_key = key;
        pending.state = ProxyState::Building;
        reg.statuses[key] = std::move(pending);
        new_jobs.push_back({src, opts});
        ++queued;
    }

    if (!new_jobs.empty()) {
        std::lock_guard<std::mutex> lk(reg.mu);
        for (auto& j : new_jobs) reg.queue.push_back(std::move(j));
        reg.ensure_worker_locked();
        reg.cv.notify_all();
    }
    return queued;
}

ProxyStatus get_proxy_status(const std::string& asset_path) {
    ProxyStatus st;
    st.asset_path = asset_path;
    st.stamp_key = media_file_stamp_key(asset_path);
    st.proxy_path = proxy_path_for(asset_path);
    if (asset_path.empty()) return st;

    {
        auto& reg = ProxyRegistry::instance();
        std::lock_guard<std::mutex> lk(reg.mu);
        auto it = reg.statuses.find(st.stamp_key);
        if (it != reg.statuses.end()) {
            if (it->second.state != ProxyState::Ready) {
                return it->second;
            }
            std::error_code ec;
            if (fs::exists(utf8_to_path(it->second.proxy_path), ec) &&
                fs::file_size(utf8_to_path(it->second.proxy_path), ec) > 0) {
                return it->second;
            }
        }
    }

    std::error_code ec;
    const fs::path p = utf8_to_path(st.proxy_path);
    if (fs::exists(p, ec) && fs::is_regular_file(p, ec)) {
        const uint64_t sz = fs::file_size(p, ec);
        if (!ec && sz > 0) {
            st.state = ProxyState::Ready;
            st.progress = 1.0;
            st.file_bytes = sz;
            const MediaProbeResult pr = probe_media_file(st.proxy_path);
            if (pr.ok) {
                st.proxy_width = static_cast<uint32_t>(std::max(0, pr.asset.width));
                st.proxy_height = static_cast<uint32_t>(std::max(0, pr.asset.height));
            }
            ProxyRegistry::instance().update_status(st.stamp_key, st);
        }
    }
    return st;
}

std::string try_resolve_proxy_path(const std::string& asset_path, bool project_proxy_enabled) {
    if (!project_proxy_enabled || asset_path.empty() || is_proxy_file_itself(asset_path)) {
        return {};
    }
    const std::string ppath = proxy_path_for(asset_path);
    if (ppath.empty()) return {};
    std::error_code ec;
    const fs::path p = utf8_to_path(ppath);
    if (fs::exists(p, ec) && fs::is_regular_file(p, ec)) {
        const uint64_t sz = fs::file_size(p, ec);
        if (!ec && sz > 0) {
            return ppath;
        }
    }
    return {};
}

bool wait_proxies_idle(int timeout_ms) {
    auto& reg = ProxyRegistry::instance();
    std::unique_lock<std::mutex> lk(reg.mu);
    return reg.idle_cv.wait_for(lk, std::chrono::milliseconds(std::max(1, timeout_ms)), [&]() {
        return reg.queue.empty() && reg.active_workers == 0;
    });
}

size_t purge_proxies(const std::string& asset_path) {
    std::error_code ec;
    size_t removed = 0;
    auto& reg = ProxyRegistry::instance();

    if (!asset_path.empty()) {
        const std::string key = media_file_stamp_key(asset_path);
        const fs::path p = utf8_to_path(proxy_path_for(asset_path));
        if (fs::exists(p, ec) && fs::remove(p, ec)) {
            ++removed;
        }
        std::lock_guard<std::mutex> lk(reg.mu);
        reg.statuses.erase(key);
        return removed;
    }

    const fs::path dir = utf8_to_path(proxy_cache_dir());
    if (fs::exists(dir, ec)) {
        for (const auto& entry : fs::directory_iterator(dir, ec)) {
            if (!entry.is_regular_file(ec)) continue;
            const std::string name = path_to_generic_utf8(entry.path().filename());
            if (name.find(".proxy.mp4") != std::string::npos) {
                if (fs::remove(entry.path(), ec)) ++removed;
            }
        }
    }
    std::lock_guard<std::mutex> lk(reg.mu);
    reg.statuses.clear();
    return removed;
}

} // namespace directcut
