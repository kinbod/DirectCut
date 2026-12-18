// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include <functional>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <vector>

#include "directcut/types.hpp"

namespace directcut {

/// Core non-linear editor state machine with 200-step value-snapshot Undo/Redo,
/// live-edit coalescing, split, ripple delete, Sticky Edges 24-step bisection, and gap closing.
class EditorModel {
public:
    static constexpr size_t kMaxUndoSteps = 200;
    static constexpr double kMinClipDuration = 1.0 / 30.0;
    static constexpr double kTouchEps = 1e-4;

    explicit EditorModel(Project initial = Project::make_default());

    const Project& project() const { return project_; }
    void set_project_direct(Project p) {
        live_snapshot_.reset();
        project_ = std::move(p);
        project_.sanitize();
    }
    void clear_history() {
        undo_stack_.clear();
        redo_stack_.clear();
        live_snapshot_.reset();
    }
    bool is_dirty() const { return dirty_; }
    bool can_undo() const { return !undo_stack_.empty(); }
    bool can_redo() const { return !redo_stack_.empty(); }
    size_t undo_count() const { return undo_stack_.size(); }
    size_t redo_count() const { return redo_stack_.size(); }
    const std::set<std::string>& trim_blockers() const { return trim_blockers_; }

    /// Standard atomic mutation that pushes a snapshot onto the Undo stack.
    bool mutate(const std::function<void(Project&)>& fn);

    /// High-frequency interactive mutation (slider/drag) without pushing each intermediate frame.
    void live(const std::function<void(Project&)>& fn);
    bool commit_live();
    void discard_live();

    bool undo();
    bool redo();

    /// Media import does not enter Undo history (matching Editroom's media/history isolation).
    std::string add_asset(MediaAsset asset);

    /// Core NLE editing primitives.
    std::string add_clip(Clip clip);
    std::vector<std::string> split_at(double time, const std::set<std::string>& filter_ids = {});
    bool remove_clips(const std::set<std::string>& ids, bool ripple = false);

    /// Sticky Edges tail trim on a single clip: pushes/pulls adjacent downstream chain using
    /// 24-step bisection to stop cleanly before blocking static clips.
    double sticky_trim_tail(const std::string& clip_id, double target_end);

    /// Ripple trim head (Q): trims clip (and linked partner) head to `target_start`, pulls the clip back
    /// to its original start, and shifts downstream clips on affected unlocked tracks to eliminate/open gaps.
    bool ripple_trim_head(const std::string& clip_id, double target_start);

    /// Ripple trim tail (W): trims clip (and linked partner) tail to `target_end` and shifts downstream
    /// clips on affected unlocked tracks by the exact duration delta without overlaps.
    bool ripple_trim_tail(const std::string& clip_id, double target_end);

    /// Closes all empty gaps on the specified track by pulling downstream clips left.
    bool close_all_gaps(const std::string& track_id);

    /// Slip edit (Y tool): shifts `source_start` by `delta_sec` across the clip and its linked A/V peers
    /// while keeping timeline `start` and `duration` strictly fixed, clamped to all linked assets' media bounds.
    /// Returns the actual applied source delta in seconds.
    double slip_clip(const std::string& clip_id, double delta_sec);

    /// Merges 2+ contiguous clips on the same unlocked track (and paired contiguous linked audio slices if present).
    /// Returns the merged clip ID, or empty string on failure (populating `out_error`).
    std::string merge_clips(
        const std::vector<std::string>& clip_ids,
        std::string* out_error = nullptr,
        bool* out_linked_audio_merged = nullptr
    );

    /// Reverses a clip (and optional asset duration lookup) safely with Undo/Redo support.
    bool reverse_clip(const std::string& clip_id);

    /// Wave 5 Undo/Redo-safe operations: Multi-mask, Stabilize, Enhance, Dual-stem VoiceIsolation,
    /// VoiceFx, SpeedRamp curve, ChromaKey V2, Portrait/Object Matte, and Proxy toggles.
    std::string add_clip_mask(const std::string& clip_id, ClipMaskItem item);
    bool update_clip_mask(
        const std::string& clip_id,
        const std::string& mask_id,
        const std::function<void(ClipMaskItem&)>& fn
    );
    bool set_clip_masks(const std::string& clip_id, std::optional<std::vector<ClipMaskItem>> masks);
    bool remove_clip_mask(const std::string& clip_id, const std::string& mask_id);
    bool clear_clip_masks(const std::string& clip_id, bool clear_legacy_mask = false);
    bool reorder_clip_masks(const std::string& clip_id, const std::vector<std::string>& ordered_ids);

    bool set_clip_stabilize(const std::string& clip_id, std::optional<StabilizeConfig> cfg);
    bool set_clip_enhance(const std::string& clip_id, std::optional<EnhanceConfig> cfg);
    bool set_clip_voice_isolation(const std::string& clip_id, std::optional<VoiceIsolation> vi);
    bool set_clip_voice_fx(const std::string& clip_id, std::optional<VoiceFxConfig> cfg);
    bool set_clip_speed_ramp(const std::string& clip_id, std::optional<SpeedRamp> ramp);
    bool set_clip_chroma_key(const std::string& clip_id, std::optional<ChromaKey> key);
    bool set_clip_portrait_matte(const std::string& clip_id, std::optional<PortraitMatte> matte);

    bool set_proxy_enabled(bool enabled);
    bool set_asset_proxy_path(const std::string& asset_id, std::optional<std::string> proxy_path);

    /// Wave 6 Undo/Redo-safe operations: Interactive point matte, Voice stem engine selection,
    /// and declarative FX package upsert.
    bool set_clip_interactive_matte(const std::string& clip_id, std::optional<InteractiveMatteConfig> cfg);
    bool add_interactive_matte_point(
        const std::string& clip_id,
        MattePointPrompt point,
        bool auto_enable = true
    );
    bool add_interactive_matte_point(
        const std::string& clip_id,
        double x,
        double y,
        bool positive = true,
        bool auto_enable = true
    );
    bool remove_interactive_matte_point(const std::string& clip_id, size_t point_index);
    bool clear_interactive_matte(const std::string& clip_id);
    bool set_clip_voice_stem_engine(const std::string& clip_id, const std::string& stem_engine);
    std::string upsert_clip_fx_package(
        const std::string& clip_id,
        const std::string& package_kind,
        const std::map<std::string, double>& params = {},
        double intensity = 1.0,
        bool enabled = true,
        const std::string& fx_id = ""
    );

    /// Wave 7 Undo/Redo-safe operations: Cross-frame interactive matte point tracks and
    /// declarative dual-texture transition packages.
    bool set_interactive_matte_point_tracks(
        const std::string& clip_id,
        std::vector<InteractiveMattePointTrack> tracks,
        bool auto_enable = true
    );
    bool set_clip_transition_package(
        const std::string& clip_id,
        bool is_out,
        const std::string& package_id,
        double duration = 0.5,
        const std::map<std::string, double>& params = {}
    );
    bool set_transition_clip_package(
        const std::string& clip_id,
        const std::string& package_id,
        const std::map<std::string, double>& params = {},
        double intensity = 1.0
    );

private:
    Project project_;
    std::vector<Project> undo_stack_;
    std::vector<Project> redo_stack_;
    std::optional<Project> live_snapshot_;
    std::set<std::string> trim_blockers_;
    bool dirty_ = false;

    void push_undo(const Project& prev);
};

} // namespace directcut
