// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#pragma once

#include "directcut/editor_model.hpp"

#include <algorithm>
#include <set>
#include <string>
#include <unordered_map>
#include <vector>

namespace directcut {

/**
 * 将区间 [cut_s, cut_e] 从 group_ids 指定的片段集合中剪除，自动处理：
 * - 两侧均保留（拆分并生成新 link_id）；
 * - 仅保留左侧（trim_tail_to）；
 * - 仅保留右侧（trim_head_to 并保持原起始时间）；
 * - 两侧皆短于 min_dur（删除整段）。
 * 返回是否存在至少一个片段被命中并修改。
 */
inline bool apply_interval_cut_to_clips(
    Project& project,
    const std::set<std::string>& group_ids,
    double cut_s,
    double cut_e,
    double min_dur,
    double touch_eps,
    std::set<std::string>* out_touched_clip_ids = nullptr) {
    std::vector<Clip> additions;
    std::set<std::string> erase_ids;
    std::unordered_map<std::string, std::string> right_link_map;
    bool applied = false;

    for (auto& c : project.clips) {
        if (!group_ids.count(c.id)) continue;
        if (cut_e <= c.start + touch_eps || cut_s >= c.end() - touch_eps) continue;

        const bool keep_left = (cut_s - c.start) >= min_dur;
        const bool keep_right = (c.end() - cut_e) >= min_dur;
        if (out_touched_clip_ids) out_touched_clip_ids->insert(c.id);
        applied = true;

        if (keep_left && keep_right) {
            Clip right = c;
            right.id = generate_uuid();
            if (c.link_id.has_value()) {
                auto& nl = right_link_map[*c.link_id];
                if (nl.empty()) nl = generate_uuid();
                right.link_id = nl;
            }
            right.trim_head_to(cut_e);
            right.start = cut_s; // 拉齐右半段贴合左半段
            right.transition_in.reset();
            c.trim_tail_to(cut_s);
            additions.push_back(std::move(right));
        } else if (keep_left && !keep_right) {
            c.trim_tail_to(cut_s);
        } else if (!keep_left && keep_right) {
            const double orig_start = c.start;
            c.trim_head_to(cut_e);
            c.start = std::max(0.0, orig_start);
        } else {
            erase_ids.insert(c.id);
        }
    }

    if (!erase_ids.empty()) {
        project.clips.erase(std::remove_if(project.clips.begin(), project.clips.end(), [&](const Clip& c) {
            return erase_ids.count(c.id) > 0;
        }), project.clips.end());
    }
    for (auto& r : additions) project.clips.push_back(std::move(r));
    return applied;
}

} // namespace directcut
