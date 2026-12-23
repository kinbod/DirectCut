// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include <nlohmann/json.hpp>

namespace directstudio {

enum class AssetKind { Character, Prop, Scene, RefMod, Audio };

enum class ShotMode { Image, T2VA, I2VA, FL2VA, Ref2VA, Motion2VA, ViggleSwap, ViggleEdit, UpscaleOnly };

enum class QualityTier { Draft, BalancedLatentUp, Native1080p, Refine7B };

enum class JobStatus { Queued, Running, Completed, Failed, Cancelled };

std::string to_string(AssetKind v);
std::optional<AssetKind> parse_asset_kind(const std::string& s);

std::string to_string(ShotMode v);
std::optional<ShotMode> parse_shot_mode(const std::string& s);

std::string to_string(QualityTier v);
std::optional<QualityTier> parse_quality_tier(const std::string& s);

std::string to_string(JobStatus v);
std::optional<JobStatus> parse_job_status(const std::string& s);

struct StudioAsset {
    std::string id;
    AssetKind kind = AssetKind::Character;
    std::string name;
    std::string file_path;
    std::optional<std::string> relative_path;
    std::optional<std::string> refmod_path;
    std::string prompt;
    std::vector<std::string> tags;
    int width = 0;
    int height = 0;
    double duration = 0.0;
    bool has_audio = false;
    nlohmann::json extra_fields = nlohmann::json::object();

    bool operator==(const StudioAsset&) const = default;
};

struct ShotRefBinding {
    std::string asset_id;
    std::string role = "ref"; // ref | first_frame | last_frame | audio
    std::string size_mode = "match"; // match | max | prompt | raw
    double strength = 1.0;

    bool operator==(const ShotRefBinding&) const = default;
};

struct ShotTake {
    std::string id;
    QualityTier tier = QualityTier::Draft;
    std::string output_path;
    std::optional<std::string> audio_path;
    int64_t seed = 20261215;
    int width = 0;
    int height = 0;
    int frames = 0;
    double duration_sec = 0.0;
    double wall_sec = 0.0;
    double peak_vram_gib = 0.0;
    bool has_audio = false;
    std::string input_fingerprint;
    std::string engine_summary;
    std::string created_at;
    nlohmann::json extra_fields = nlohmann::json::object();

    bool operator==(const ShotTake&) const = default;
};

struct ShotCutToNext {
    std::string kind;       // "" | "action" | "reaction"
    std::string lead_out;   // visible end beat before the cut (<= 24 words)
    std::string next_frame; // opening composition / pose of the next shot (<= 24 words)
    std::string match;      // shared visual anchor across the cut (<= 24 words)

    bool empty() const { return kind.empty(); }
    bool operator==(const ShotCutToNext&) const = default;
};

struct StudioCanvasNode {
    std::string id;
    std::string kind = "shot"; // script | character | prop | scene | shot | voice | subtitle | export
    std::string ref_id;        // linked StudioAsset.id or StudioShot.id
    std::string label;
    double x = 0.0;
    double y = 0.0;
    double width = 240.0;
    double height = 132.0;
    nlohmann::json data = nlohmann::json::object();

    bool operator==(const StudioCanvasNode&) const = default;
};

struct StudioCanvasEdge {
    std::string id;
    std::string from_node_id;
    std::string to_node_id;
    std::string port = "flow"; // ref | first_frame | last_frame | audio | flow | subtitle

    bool operator==(const StudioCanvasEdge&) const = default;
};

struct StudioCanvasGraph {
    int64_t revision = 1;
    std::vector<StudioCanvasNode> nodes;
    std::vector<StudioCanvasEdge> edges;

    bool operator==(const StudioCanvasGraph&) const = default;
};

struct StudioSubtitleCue {
    std::string id;
    std::string shot_id;
    std::string speaker;
    std::string text;
    double start_sec = 0.0;
    double end_sec = 0.0;

    bool operator==(const StudioSubtitleCue&) const = default;
};

struct StudioShot {
    std::string id;
    std::string code;   // e.g. S01
    std::string title;
    ShotMode mode = ShotMode::FL2VA;
    QualityTier preferred_tier = QualityTier::BalancedLatentUp;
    std::string prompt;
    std::string audio_prompt;
    std::string speaker;
    std::string dialogue;
    int width = 960;
    int height = 544;
    std::string video_resolution = "544p";   // 480p | 544p | 768p | 1080p | custom
    std::string video_aspect_ratio = "16:9"; // 16:9 | 9:16 | 1:1 | 4:3 | 3:4 | 21:9
    int frames = 56;     // auto-snapped to 17k + 5
    double fps = 24.0;
    int steps = 8;
    int64_t seed = 20261215;
    bool spark = true;
    bool generate_audio = true;
    std::optional<std::string> first_frame_asset_id;
    std::optional<std::string> last_frame_asset_id;
    std::optional<std::string> motion_video_asset_id;
    std::string motion_video_path;
    std::string motion_engine = "omniref_motion"; // omniref_motion | controlnet_canny
    double motion_strength = 0.90;                // 0.2..1.5
    double motion_end_pct = 0.65;                 // 0.2..1.0
    std::string motion_audio_mode = "forced";     // forced | generate | none
    bool ref_cache_dna = false;                   // --ref-cache dna for Ref2VA / Motion2VA
    std::string video_engine = "auto";            // auto | h3_fl2va | fasth3_omniref | pi_h3_1_5_4step | pi_h3_1_5_2step | h3_full_30step | anyflow2_ref2va | anyflow2_t2va | pika_h3_flex | lightx2v_turbo | singularity_v1_3 | codec_opsd_ref2va | viggle_swap | viggle_edit
    std::string two_stage_upscaler = "none";      // none | seedvr2_7b_lab_1080p | relayvsr_x2 | relayvsr_x4 | taomate_refvsr | h3_latent_upscaler
    std::string viggle_quant = "nvfp4";           // auto | nvfp4 | nvfp4a8 | int8 | int4 | w4a8
    std::string viggle_pins = "12";               // CSV pin frame indices
    double viggle_megapixels = 0.38;              // 0.25 .. 0.65
    std::string spectral_mode = "off";            // off | on | speed | fixed
    std::string spectral_schedule = "0.65@0,1.0@2";
    std::string step_cache = "off";               // off | liteca | tea
    std::string window_blend = "off";             // off | average | pin | warmup
    std::string ref_tokens_mode = "auto";         // auto | full | codec
    bool facefix = false;
    bool diff_diffusion = false;
    std::vector<ShotRefBinding> refs;
    std::vector<std::string> dials;
    std::vector<ShotTake> takes;
    std::optional<std::string> active_take_id;
    std::string scene_tag;
    ShotCutToNext cut_to_next;
    std::string notes;
    // Extended image generation fields (Image Studio)
    std::string image_model = "ideogram_4_6";
    std::string custom_checkpoint;
    std::string lora_path;
    double lora_strength = 0.75;
    std::string sampler;
    double cfg_scale = 0.0;
    std::string upscale_after = "none"; // none | relayvsr_x2 | relayvsr_x4 | seedvr2_3b | seedvr2_7b | seedvr2_7b_sharp
    // Image generation & editing mode fields (t2i | edit | inpaint)
    std::string image_task = "t2i";
    std::string source_image_path;
    std::string mask_image_path;
    double denoise = 0.75;
    bool snapback = true;
    nlohmann::json extra_fields = nlohmann::json::object();

    const ShotTake* find_take(const std::string& take_id) const;
    const ShotTake* resolved_take() const;

    bool operator==(const StudioShot&) const = default;
};

struct TelaConfig {
    // 本机运行时路径（不持久化至 .dstudio，运行时由 %APPDATA%\DirectCut\engines\tela.json -> 环境变量 -> PATH 解析）
    std::string tela_exe;
    std::string models_dir;
    std::string comfyui_models_dir;
    std::string output_dir;
    std::string spill_dir; // 低显存 6G-8G 卡 NVMe 流式卸载目录（--spill-dir），仅存本机 tela.json
    std::vector<std::string> extra_model_dirs;
    std::map<std::string, std::string> registered_files;
    // 打开旧版 .dstudio 时检测到的绝对路径（供界面提示导入本机配置，保存时自动剥离）
    std::map<std::string, std::string> legacy_paths_to_adopt;

    // 默认模型逻辑文件名（不含盘符或目录前缀，运行时按 modelsDir + extraModelDirs 下的标准子目录解析）
    std::string ideogram_checkpoint = "ideogram_4.6_int8_convrot.safetensors";
    std::string ideogram_text_encoder = "qwen3vl_8b_int8_convrot.safetensors";
    std::string ideogram_vae = "flux2-vae.safetensors";
    std::string ideogram_skin_lora; // 社区可选 LoRA，需通过本地导入/本机登记启用
    // Dedicated H3 Image & OmniRef still checkpoints
    std::string h3_image_checkpoint = "minimax_h3_image_pruned_int8_convrot.safetensors";
    std::string h3_image_vae = "minimax_h3_image_vae_fp16.safetensors";
    std::string ostris_h3_image_vae = "ostris_h3_image_vae_fp16.safetensors";
    std::string h3_omniref_checkpoint = "fasth3_omniref_8step_pruned_int8_convrot.safetensors";
    // H3 + LatentUpscaler + Upscalers
    std::string h3_fl2va_checkpoint = "minimax_h3_fl2va_pruned_int8_convrot.safetensors";
    std::string h3_ref2va_checkpoint = "fasth3_omniref_8step_pruned_int8_convrot.safetensors";
    std::string h3_turbo4_lora = "minimax_h3_fl2v_turbo_4step_v1.0_768p_comfyui_bf16.safetensors";
    std::string h3_turbo8_lora = "minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors";
    std::string anyflow2_ref2va_lora = "anyflow2_h3_ref2va_33b_4step_bf16.safetensors";
    std::string anyflow2_t2va_lora = "anyflow2_h3_t2va_33b_4step_bf16.safetensors";
    std::string pika_h3_flex_fl2va_lora = "pika_h3_flex_fl2va_v1_bf16.safetensors";
    std::string pika_h3_flex_ref2va_lora = "pika_h3_flex_ref2va_v1_bf16.safetensors";
    std::string lightx2v_ref2v_turbo_lora = "minimax_h3_ref2v_turbo_4step_v0.1_comfyui_bf16.safetensors";
    std::string singularity_ref2va_checkpoint = "Minimax-h3_Singularity_ref2va_Pruned_v1.3_int8.safetensors";
    std::string codec_opsd_ref2va_checkpoint = "codec_opsd_h3_ref2va_4step_int8.safetensors";
    std::string taomate_refvsr_checkpoint = "taomate_refvsr_upsampler.safetensors";
    std::string plato_key_path = "";
    std::string latent_upscaler_3d; // 需通过本地导入/模型目录探测启用
    std::string relayvsr_x2_checkpoint = "relayvsr_x2_lightx2v_int8_convrot.safetensors";
    std::string relayvsr_x2_vae = "relayvsr_flash_vae_x2_fp32.safetensors";
    std::string relayvsr_x4_checkpoint = "relayvsr_x4_int8_convrot.safetensors";
    std::string relayvsr_x4_vae = "relayvsr_flash_vae_x4_fp32.safetensors";
    std::string seedvr2_3b_checkpoint = "seedvr2_3b_int8_convrot.safetensors";
    std::string seedvr2_7b_checkpoint = "seedvr2_7b_int8_convrot.safetensors";
    std::string seedvr2_7b_sharp_checkpoint = "seedvr2_7b_sharp_int8_convrot.safetensors";
    std::string seedvr2_vae = "seedvr2_ema_vae_fp16.safetensors";
    std::string fun_controlnet_union = "minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors";
    std::string pi_h3_1_5_4step_adapter = "pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors";
    std::string pi_h3_1_5_2step_adapter = "pi_h3_1_5_2step_dwd_adapter_int8_convrot.safetensors";
    std::string viggle_swap_checkpoint = "viggle-remake-swap-nvfp4.safetensors";
    std::string viggle_edit_checkpoint = "viggle-remake-edit-nvfp4.safetensors";
    std::string viggle_preset_txt; // 运行时相对当前 tela.exe 上级目录 ../presets/viggle-remake.txt 定位

    // 工程级偏好（唯一持久化进 .dstudio 的字段）
    std::string vram_budget = "auto";
    std::string vram_tier_preset = "auto"; // auto | vram_6_8g | vram_12_16g | vram_24g | vram_32g_plus
    std::string video_vae_quant;           // 空=自动检测老版量化 VAE，或显式 "int8:bf16" / "fp16"
    bool auto_downscale_refs_1024 = true;  // 投喂 tela 前自动将参考图预缩至长边 <= 1024px（16px 对齐）
    bool allow_low_vram_spectral = false;  // 低显存抽卡期（Draft）受控开启 --spectral on
    bool preload_codecs = true;
    int default_serve_port = 18781;
    std::string preview_mode = "on";     // off | auto | on
    std::string preview_proto = "kitty"; // kitty | auto | off
    double preview_scale = 1.0;          // 0.5 .. 4.0

    bool operator==(const TelaConfig&) const = default;
};

/// 判断路径是否为本机绝对路径（Windows 盘符 / UNC / POSIX 根路径）。
bool is_absolute_machine_path(const std::string& path);

struct StudioProject {
    int version = 1;
    std::string id;
    std::string name = "Untitled DirectCut";
    int target_width = 1920;
    int target_height = 1080;
    double target_fps = 24.0;
    TelaConfig tela_config;
    std::vector<StudioAsset> assets;
    std::vector<StudioShot> shots;
    StudioCanvasGraph canvas;
    std::vector<StudioSubtitleCue> subtitles;
    nlohmann::json extra_fields = nlohmann::json::object();

    static StudioProject make_default(const std::string& project_name = "Untitled DirectCut");

    const StudioAsset* find_asset(const std::string& asset_id) const;
    StudioAsset* find_asset_mut(const std::string& asset_id);
    const StudioShot* find_shot(const std::string& shot_id) const;
    StudioShot* find_shot_mut(const std::string& shot_id);

    void sanitize();
    void stamp_relative_paths(const std::string& project_dir);
    int resolve_moved_media(const std::string& project_dir);

    bool operator==(const StudioProject&) const = default;
};

nlohmann::json to_json(const StudioAsset& a);
StudioAsset asset_from_json(const nlohmann::json& j);
nlohmann::json to_json(const ShotRefBinding& b);
ShotRefBinding ref_binding_from_json(const nlohmann::json& j);
nlohmann::json to_json(const ShotTake& t);
ShotTake take_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioShot& s);
StudioShot shot_from_json(const nlohmann::json& j);
nlohmann::json to_json(const TelaConfig& c);
TelaConfig tela_config_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioCanvasNode& n);
StudioCanvasNode canvas_node_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioCanvasEdge& e);
StudioCanvasEdge canvas_edge_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioCanvasGraph& g);
StudioCanvasGraph canvas_graph_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioSubtitleCue& c);
StudioSubtitleCue subtitle_cue_from_json(const nlohmann::json& j);
nlohmann::json to_json(const StudioProject& p);
StudioProject project_from_json(const nlohmann::json& j);

std::string serialize_studio_project(const StudioProject& p);
StudioProject parse_studio_project(const std::string& text);

/// Atomically writes a `.dstudio` project file (temp file + replace) using UTF-8 paths.
void save_studio_file(const std::string& file_path, StudioProject project);

/// Reads a `.dstudio` file and resolves moved assets relative to the project folder.
StudioProject load_studio_file(const std::string& file_path);

} // namespace directstudio
