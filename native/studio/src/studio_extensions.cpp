// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectStudio
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directstudio/studio_extensions.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <queue>
#include <set>
#include <sstream>
#include <unordered_map>

#include "directcut/room_io.hpp"
#include "directstudio/studio_features.hpp"
#include "directstudio/tela_runtime.hpp"

namespace fs = std::filesystem;

namespace directstudio {

namespace {

std::string lower_ascii_ext(std::string s) {
    for (char& c : s) {
        if (static_cast<unsigned char>(c) < 0x80) {
            c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        }
    }
    return s;
}

std::string trim_ext(const std::string& s) {
    size_t b = 0;
    while (b < s.size() && (s[b] == ' ' || s[b] == '\t' || s[b] == '\r' || s[b] == '\n')) ++b;
    size_t e = s.size();
    while (e > b && (s[e - 1] == ' ' || s[e - 1] == '\t' || s[e - 1] == '\r' || s[e - 1] == '\n')) --e;
    return s.substr(b, e - b);
}

void write_atomic_ext(const fs::path& dst, const std::string& data) {
    if (dst.has_parent_path()) {
        std::error_code ec;
        fs::create_directories(dst.parent_path(), ec);
    }
    const fs::path tmp = directcut::utf8_to_path(directcut::path_to_utf8(dst) + ".tmp");
    {
        std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
        if (!ofs.is_open()) throw std::runtime_error("Cannot open file for writing: " + directcut::path_to_utf8(dst));
        ofs.write(data.data(), static_cast<std::streamsize>(data.size()));
        ofs.flush();
    }
    std::error_code ec;
    fs::rename(tmp, dst, ec);
    if (ec) {
        fs::remove(dst, ec);
        ec.clear();
        fs::rename(tmp, dst, ec);
    }
}

nlohmann::json make_story_choice(
    const std::string& id,
    const std::string& label,
    const std::string& target,
    const std::string& cond = {},
    const std::string& eff = {},
    double hx = 50.0,
    double hy = 70.0) {
    nlohmann::json c = {
        {"id", id},
        {"label", label},
        {"targetNodeId", target},
        {"hotspotX", hx},
        {"hotspotY", hy}
    };
    if (!cond.empty()) c["conditionExpr"] = cond;
    if (!eff.empty()) c["effectExpr"] = eff;
    return c;
}

bool eval_condition(const std::string& expr, const nlohmann::json& vars) {
    const std::string t = trim_ext(expr);
    if (t.empty()) return true;
    const std::vector<std::string> ops = {">=", "<=", "==", "!=", ">", "<"};
    for (const auto& op : ops) {
        const size_t pos = t.find(op);
        if (pos == std::string::npos) continue;
        const std::string lhs_key = trim_ext(t.substr(0, pos));
        const std::string rhs_raw = trim_ext(t.substr(pos + op.size()));
        if (!vars.contains(lhs_key)) return false;
        const auto& lv = vars.at(lhs_key);
        if (lv.is_boolean()) {
            const bool lb = lv.get<bool>();
            const bool rb = (lower_ascii_ext(rhs_raw) == "true" || rhs_raw == "1");
            if (op == "==") return lb == rb;
            if (op == "!=") return lb != rb;
            return false;
        }
        if (lv.is_number()) {
            try {
                const double lnum = lv.get<double>();
                const double rnum = std::stod(rhs_raw);
                if (op == ">=") return lnum >= rnum;
                if (op == "<=") return lnum <= rnum;
                if (op == "==") return std::abs(lnum - rnum) < 1e-6;
                if (op == "!=") return std::abs(lnum - rnum) >= 1e-6;
                if (op == ">")  return lnum > rnum;
                if (op == "<")  return lnum < rnum;
            } catch (...) {
                return false;
            }
        }
        const std::string ls = lv.is_string() ? lv.get<std::string>() : lv.dump();
        std::string rs = rhs_raw;
        if (rs.size() >= 2 && ((rs.front() == '"' && rs.back() == '"') || (rs.front() == '\'' && rs.back() == '\''))) {
            rs = rs.substr(1, rs.size() - 2);
        }
        if (op == "==") return ls == rs;
        if (op == "!=") return ls != rs;
        return false;
    }
    if (vars.contains(t) && vars.at(t).is_boolean()) return vars.at(t).get<bool>();
    return true;
}

void apply_effect(const std::string& expr, nlohmann::json& vars) {
    std::istringstream iss(expr);
    std::string stmt;
    while (std::getline(iss, stmt, ';')) {
        const std::string t = trim_ext(stmt);
        if (t.empty()) continue;
        auto try_op = [&](const std::string& op) -> bool {
            const size_t pos = t.find(op);
            if (pos == std::string::npos) return false;
            const std::string k = trim_ext(t.substr(0, pos));
            std::string rhs = trim_ext(t.substr(pos + op.size()));
            if (k.empty()) return true;
            if (op == "+=" || op == "-=") {
                const double cur = (vars.contains(k) && vars.at(k).is_number()) ? vars.at(k).get<double>() : 0.0;
                try {
                    const double d = std::stod(rhs);
                    vars[k] = (op == "+=") ? (cur + d) : (cur - d);
                } catch (...) {}
                return true;
            }
            if (lower_ascii_ext(rhs) == "true" || lower_ascii_ext(rhs) == "false") {
                vars[k] = (lower_ascii_ext(rhs) == "true");
                return true;
            }
            try {
                size_t idx = 0;
                const double d = std::stod(rhs, &idx);
                if (idx == rhs.size()) {
                    vars[k] = d;
                    return true;
                }
            } catch (...) {}
            if (rhs.size() >= 2 && ((rhs.front() == '"' && rhs.back() == '"') || (rhs.front() == '\'' && rhs.back() == '\''))) {
                rhs = rhs.substr(1, rhs.size() - 2);
            }
            vars[k] = rhs;
            return true;
        };
        if (try_op("+=")) continue;
        if (try_op("-=")) continue;
        try_op("=");
    }
}

std::string format_srt_ts_ext(double sec) {
    if (sec < 0.0) sec = 0.0;
    const int64_t total_ms = static_cast<int64_t>(std::llround(sec * 1000.0));
    const int64_t ms = total_ms % 1000;
    const int64_t total_s = total_ms / 1000;
    const int64_t s = total_s % 60;
    const int64_t total_m = total_s / 60;
    const int64_t m = total_m % 60;
    const int64_t h = total_m / 60;
    std::ostringstream oss;
    oss << std::setw(2) << std::setfill('0') << h << ":"
        << std::setw(2) << std::setfill('0') << m << ":"
        << std::setw(2) << std::setfill('0') << s << ","
        << std::setw(3) << std::setfill('0') << ms;
    return oss.str();
}

} // namespace

// ============================================================================
// 1. Interactive Story (FMV / Branching Narrative)
// ============================================================================

std::vector<std::string> list_interactive_story_preset_ids() {
    return {"urban_suspense", "palace_intrigue", "cyber_escape"};
}

std::optional<nlohmann::json> make_interactive_story_preset_json(const std::string& preset_id) {
    const std::string k = lower_ascii_ext(preset_id);
    const std::string now = current_iso8601_utc();

    if (k == "urban_suspense") {
        return nlohmann::json{
            {"presetId", "urban_suspense"},
            {"title", "天台密约 · 互动悬疑短剧"},
            {"genre", "都市悬疑"},
            {"startNodeId", "n_start"},
            {"variables", nlohmann::json::array({
                {{"key", "trust"}, {"label", "信任度"}, {"type", "number"}, {"initialValue", 50}, {"min", 0}, {"max", 100}},
                {{"key", "clue_key"}, {"label", "持有密匙"}, {"type", "boolean"}, {"initialValue", false}}
            })},
            {"nodes", nlohmann::json::array({
                {
                    {"id", "n_start"}, {"code", "N01"}, {"title", "天台来电 · 抉择入口"},
                    {"speaker", "林风"}, {"dialogue", "匿名电话警告我三分钟内撤离，但楼梯间传来了熟悉的脚步声。"},
                    {"prompt", "Vertical 9:16 sunlit rooftop terrace, East Asian detective holding phone beside stairwell door, morning daylight."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("c1", "原地等待来人现身", "n_confront", "", "trust += 20; clue_key = true", 35, 68),
                        make_story_choice("c2", "立即藏身通风管道观察", "n_stealth", "", "trust -= 10", 65, 68)
                    })}
                },
                {
                    {"id", "n_confront"}, {"code", "N02"}, {"title", "故人递信 · 密匙交接"},
                    {"speaker", "苏晚"}, {"dialogue", "果然只有你敢留下来，这是三年前案卷的最后一把密匙。"},
                    {"prompt", "Vertical 9:16 reverse shot, woman in beige trench coat extending brass key and sealed dossier in crisp daylight."},
                    {"interactionStyle", "prop_drag"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("c3", "追问幕后签名者", "n_end_truth", "trust >= 60", "trust += 20", 40, 65),
                        make_story_choice("c4", "先收下密匙各自撤离", "n_end_escape", "", "", 65, 65)
                    })}
                },
                {
                    {"id", "n_stealth"}, {"code", "N03"}, {"title", "暗处窥探 · 意外发现"},
                    {"speaker", "林风"}, {"dialogue", "苏晚在天台边缘留下了一只加密U盘就迅速下楼了。"},
                    {"prompt", "Vertical 9:16 rooftop AC unit shadow POV watching woman place silver USB drive on concrete parapet."},
                    {"interactionStyle", "scene_hotspots"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("c5", "拾取U盘并追下楼梯", "n_end_escape", "", "clue_key = true", 50, 62)
                    })}
                },
                {
                    {"id", "n_end_truth"}, {"code", "END_A"}, {"title", "结局 A · 真相大白"},
                    {"speaker", "林风"}, {"dialogue", "凭借足够信任与密匙，我们当场锁定了大厅里的真正幕后人！"},
                    {"prompt", "Vertical 9:16 heroic sunlit rooftop close-up, both investigators standing united over glass skyline."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "真结局 · 联手破局"},
                    {"choices", nlohmann::json::array()}
                },
                {
                    {"id", "n_end_escape"}, {"code", "END_B"}, {"title", "结局 B · 暗夜潜行"},
                    {"speaker", "旁白"}, {"dialogue", "线索已经到手，真正的反击将在下一集打响。"},
                    {"prompt", "Vertical 9:16 cinematic stairwell exit frame, crisp daylight doorway silhouette."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "普通结局 · 悬念续集"},
                    {"choices", nlohmann::json::array()}
                }
            })},
            {"updatedAt", now}
        };
    }

    if (k == "palace_intrigue") {
        return nlohmann::json{
            {"presetId", "palace_intrigue"},
            {"title", "朱廊密诏 · 古风权谋互动剧"},
            {"genre", "古装权谋"},
            {"startNodeId", "p_start"},
            {"variables", nlohmann::json::array({
                {{"key", "influence"}, {"label", "朝堂声望"}, {"type", "number"}, {"initialValue", 40}, {"min", 0}, {"max", 100}},
                {{"key", "jade_paired"}, {"label", "双玉合璧"}, {"type", "boolean"}, {"initialValue", false}}
            })},
            {"nodes", nlohmann::json::array({
                {
                    {"id", "p_start"}, {"code", "P01"}, {"title", "朱廊晨遇 · 玉佩试探"},
                    {"speaker", "沈清"}, {"dialogue", "顾大人十年前借走我沈家商路北上，今日这半枚玉佩可还认得？"},
                    {"prompt", "Vertical 9:16 Tang vermilion corridor courtyard, woman in celadon hanfu holding white jade half."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("pc1", "取出另一半玉佩当场相认", "p_ally", "", "jade_paired = true; influence += 30", 40, 68),
                        make_story_choice("pc2", "佯装不知试探周围耳目", "p_guard", "", "influence += 10", 65, 68)
                    })}
                },
                {
                    {"id", "p_ally"}, {"code", "P02"}, {"title", "长廊结盟 · 密诏浮现"},
                    {"speaker", "顾言"}, {"dialogue", "亥时城门即封，唯有持双玉印信方可出关赴京呈递密诏。"},
                    {"prompt", "Vertical 9:16 close-up of two white jade halves uniting cleanly in morning sunbeams."},
                    {"interactionStyle", "character_walk"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("pc3", "即刻随顾言南门突围", "p_end_win", "influence >= 60", "", 50, 68),
                        make_story_choice("pc4", "留守城内暗中联络旧部", "p_end_wait", "", "", 50, 80)
                    })}
                },
                {
                    {"id", "p_guard"}, {"code", "P03"}, {"title", "暗哨退去 · 另约子时"},
                    {"speaker", "顾言"}, {"dialogue", "阁中眼线众多，我已在茶盏下压了出城手令，各自保重。"},
                    {"prompt", "Vertical 9:16 stone tea table with subtle folded decree under porcelain cup."},
                    {"interactionStyle", "scene_hotspots"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("pc5", "收起手令静待子时", "p_end_wait", "", "", 50, 65)
                    })}
                },
                {
                    {"id", "p_end_win"}, {"code", "END_WIN"}, {"title", "结局 · 破局入京"},
                    {"speaker", "沈清"}, {"dialogue", "双玉合璧号令旧部，晨光之中二人策马直奔帝京。"},
                    {"prompt", "Vertical 9:16 sunlit palace gate opening cleanly into golden horizon."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "完美结局 · 双玉破局"},
                    {"choices", nlohmann::json::array()}
                },
                {
                    {"id", "p_end_wait"}, {"code", "END_WAIT"}, {"title", "结局 · 潜龙待时"},
                    {"speaker", "旁白"}, {"dialogue", "风波暂息，下一章权谋棋局才刚刚拉开序幕。"},
                    {"prompt", "Vertical 9:16 calm Tang courtyard eaves at sunset."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "分支结局 · 蓄势待发"},
                    {"choices", nlohmann::json::array()}
                }
            })},
            {"updatedAt", now}
        };
    }

    if (k == "cyber_escape") {
        return nlohmann::json{
            {"presetId", "cyber_escape"},
            {"title", "近地轨道危机 · 科幻互动影游"},
            {"genre", "科幻悬疑"},
            {"startNodeId", "s_start"},
            {"variables", nlohmann::json::array({
                {{"key", "oxygen"}, {"label", "舱室氧压"}, {"type", "number"}, {"initialValue", 85}, {"min", 0}, {"max", 100}},
                {{"key", "override_code"}, {"label", "超级权限"}, {"type", "boolean"}, {"initialValue", false}}
            })},
            {"nodes", nlohmann::json::array({
                {
                    {"id", "s_start"}, {"code", "S01"}, {"title", "三号舱脉冲 · 异常告警"},
                    {"speaker", "苏衡"}, {"dialogue", "观测舱捕获去年失联七号舱的重复加密信号，必须立刻决定方案！"},
                    {"prompt", "16:9 orbital station observation deck, curved Earth viewport, glowing telemetry console."},
                    {"interactionStyle", "scene_hotspots"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("sc1", "解码信号获取控制权限", "s_decode", "", "override_code = true; oxygen -= 15", 35, 65),
                        make_story_choice("sc2", "立即切断外联保住氧压", "s_end_safe", "", "oxygen += 5", 65, 65)
                    })}
                },
                {
                    {"id", "s_decode"}, {"code", "S02"}, {"title", "舱门重启 · 唤醒信号"},
                    {"speaker", "陆远"}, {"dialogue", "权限解码完成！但主控台显示休眠舱外气压正在快速下降。"},
                    {"prompt", "16:9 close-up of orbital navigator pressing amber override console key."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", false},
                    {"choices", nlohmann::json::array({
                        make_story_choice("sc3", "启用应急对接救回七号舱", "s_end_hero", "override_code == true", "", 50, 68),
                        make_story_choice("sc4", "放弃对接紧急返航", "s_end_safe", "", "", 50, 80)
                    })}
                },
                {
                    {"id", "s_end_hero"}, {"code", "END_HERO"}, {"title", "结局 · 星海重逢"},
                    {"speaker", "苏衡"}, {"dialogue", "对接通道灯亮起的那一刻，七号舱的舱门缓缓向我们敞开。"},
                    {"prompt", "16:9 wide orbital station exterior docking cleanly above sunlit blue Earth."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "隐藏结局 · 成功救援"},
                    {"choices", nlohmann::json::array()}
                },
                {
                    {"id", "s_end_safe"}, {"code", "END_SAFE"}, {"title", "结局 · 静默返航"},
                    {"speaker", "陆远"}, {"dialogue", "观测舱稳步脱离轨道阴影，但那段神秘信号仍在深空回响。"},
                    {"prompt", "16:9 orbital capsule gliding peacefully into sunlit horizon."},
                    {"interactionStyle", "drama_buttons"}, {"isEnding", true}, {"endingTag", "常规结局 · 安全返航"},
                    {"choices", nlohmann::json::array()}
                }
            })},
            {"updatedAt", now}
        };
    }

    return std::nullopt;
}

nlohmann::json build_interactive_story_from_project(const StudioProject& proj) {
    nlohmann::json nodes = nlohmann::json::array();
    if (proj.shots.empty()) {
        return *make_interactive_story_preset_json("urban_suspense");
    }
    for (size_t i = 0; i < proj.shots.size(); ++i) {
        const auto& s = proj.shots[i];
        const bool is_last = (i + 1 == proj.shots.size());
        nlohmann::json choices = nlohmann::json::array();
        if (!is_last) {
            choices.push_back(make_story_choice(
                "ch_" + s.id + "_next",
                "继续推进 → " + proj.shots[i + 1].title,
                "node_" + proj.shots[i + 1].id,
                "",
                "progress += 1"));
            if (i + 2 < proj.shots.size()) {
                choices.push_back(make_story_choice(
                    "ch_" + s.id + "_skip",
                    "快速切入 → " + proj.shots[i + 2].title,
                    "node_" + proj.shots[i + 2].id,
                    "",
                    "progress += 2"));
            }
        }
        const auto* tk = s.resolved_take();
        nlohmann::json nd = {
            {"id", "node_" + s.id},
            {"code", s.code.empty() ? ("N0" + std::to_string(i + 1)) : s.code},
            {"title", s.title.empty() ? ("剧情节点 " + std::to_string(i + 1)) : s.title},
            {"speaker", s.speaker.empty() ? "旁白" : s.speaker},
            {"dialogue", s.dialogue.empty() ? s.prompt.substr(0, std::min<size_t>(s.prompt.size(), 90)) : s.dialogue},
            {"prompt", s.prompt},
            {"shotId", s.id},
            {"interactionStyle", "drama_buttons"},
            {"isEnding", is_last},
            {"choices", std::move(choices)}
        };
        if (tk && !tk->output_path.empty()) nd["mediaPath"] = tk->output_path;
        if (is_last) nd["endingTag"] = "主线结局";
        nodes.push_back(std::move(nd));
    }

    return {
        {"presetId", "from_shots"},
        {"title", proj.name + " · 互动影游版"},
        {"genre", "由分镜导入"},
        {"startNodeId", "node_" + proj.shots.front().id},
        {"variables", nlohmann::json::array({
            {{"key", "progress"}, {"label", "剧情推进度"}, {"type", "number"}, {"initialValue", 0}, {"min", 0}, {"max", 20}}
        })},
        {"nodes", std::move(nodes)},
        {"updatedAt", current_iso8601_utc()}
    };
}

nlohmann::json validate_interactive_story_bfs(const nlohmann::json& story) {
    nlohmann::json issues = nlohmann::json::array();
    if (!story.is_object() || !story.contains("nodes") || !story.at("nodes").is_array() || story.at("nodes").empty()) {
        issues.push_back({{"severity", "error"}, {"code", "empty_story"}, {"message", "互动剧情节点为空"}});
        return {
            {"ok", false},
            {"totalNodes", 0},
            {"reachableCount", 0},
            {"endingCount", 0},
            {"unreachableNodeIds", nlohmann::json::array()},
            {"brokenTargetLinks", nlohmann::json::array()},
            {"deadEndNonEndingIds", nlohmann::json::array()},
            {"cycleDetected", false},
            {"issues", issues}
        };
    }

    const auto& nodes = story.at("nodes");
    std::unordered_map<std::string, nlohmann::json> by_id;
    int ending_count = 0;
    for (const auto& n : nodes) {
        const std::string nid = n.value("id", "");
        if (!nid.empty()) by_id[nid] = n;
        if (n.value("isEnding", false)) ++ending_count;
    }

    std::string start_id = story.value("startNodeId", "");
    if (start_id.empty() && !nodes.empty()) start_id = nodes[0].value("id", "");

    std::set<std::string> visited;
    std::queue<std::string> q;
    if (by_id.count(start_id)) {
        visited.insert(start_id);
        q.push(start_id);
    } else {
        issues.push_back({{"severity", "error"}, {"code", "missing_start"}, {"message", "起始节点不存在: " + start_id}});
    }

    nlohmann::json broken = nlohmann::json::array();
    nlohmann::json dead_ends = nlohmann::json::array();
    bool cycle_detected = false;

    while (!q.empty()) {
        const std::string cur_id = q.front();
        q.pop();
        const auto& cur = by_id[cur_id];
        const bool is_end = cur.value("isEnding", false);
        const auto choices = cur.contains("choices") && cur.at("choices").is_array() ? cur.at("choices") : nlohmann::json::array();
        if (!is_end && choices.empty()) {
            dead_ends.push_back(cur_id);
            issues.push_back({
                {"severity", "warning"},
                {"code", "dead_end_non_ending"},
                {"nodeId", cur_id},
                {"message", "非结局节点「" + cur.value("title", cur_id) + "」没有任何出口选项"}
            });
        }
        for (const auto& c : choices) {
            const std::string tid = c.value("targetNodeId", "");
            if (tid.empty() || !by_id.count(tid)) {
                broken.push_back({{"fromNodeId", cur_id}, {"choiceId", c.value("id", "")}, {"targetNodeId", tid}});
                issues.push_back({
                    {"severity", "error"},
                    {"code", "broken_link"},
                    {"nodeId", cur_id},
                    {"message", "选项「" + c.value("label", "") + "」指向不存在的节点: " + tid}
                });
            } else {
                if (visited.count(tid)) {
                    cycle_detected = true;
                } else {
                    visited.insert(tid);
                    q.push(tid);
                }
            }
        }
    }

    nlohmann::json unreachable = nlohmann::json::array();
    for (const auto& n : nodes) {
        const std::string nid = n.value("id", "");
        if (!visited.count(nid)) {
            unreachable.push_back(nid);
            issues.push_back({
                {"severity", "warning"},
                {"code", "unreachable_node"},
                {"nodeId", nid},
                {"message", "节点「" + n.value("title", nid) + "」从起始节点不可达"}
            });
        }
    }
    if (ending_count == 0) {
        issues.push_back({{"severity", "warning"}, {"code", "no_ending"}, {"message", "尚未标记任何结局节点 (isEnding=true)"}});
    }

    const bool ok = broken.empty() && by_id.count(start_id) > 0;
    return {
        {"ok", ok},
        {"startNodeId", start_id},
        {"totalNodes", nodes.size()},
        {"reachableCount", visited.size()},
        {"endingCount", ending_count},
        {"unreachableNodeIds", unreachable},
        {"brokenTargetLinks", broken},
        {"deadEndNonEndingIds", dead_ends},
        {"cycleDetected", cycle_detected},
        {"issues", issues}
    };
}

nlohmann::json simulate_interactive_story(const nlohmann::json& story, const nlohmann::json& choices) {
    if (!story.is_object() || !story.contains("nodes") || !story.at("nodes").is_array() || story.at("nodes").empty()) {
        return {{"ok", false}, {"error", "Interactive story has no nodes"}};
    }
    std::unordered_map<std::string, nlohmann::json> by_id;
    for (const auto& n : story.at("nodes")) by_id[n.value("id", "")] = n;

    nlohmann::json vars = nlohmann::json::object();
    if (story.contains("variables") && story.at("variables").is_array()) {
        for (const auto& v : story.at("variables")) {
            const std::string k = v.value("key", "");
            if (!k.empty() && v.contains("initialValue")) vars[k] = v.at("initialValue");
        }
    }

    std::string cur_id = story.value("startNodeId", story.at("nodes")[0].value("id", ""));
    if (!by_id.count(cur_id)) {
        return {{"ok", false}, {"error", "startNodeId not found: " + cur_id}};
    }

    nlohmann::json trace = nlohmann::json::array({cur_id});
    if (choices.is_array()) {
        for (const auto& step : choices) {
            const std::string sel = step.is_string() ? step.get<std::string>() : "";
            if (sel.empty()) continue;
            const auto& cur = by_id[cur_id];
            const auto ch_arr = cur.contains("choices") && cur.at("choices").is_array() ? cur.at("choices") : nlohmann::json::array();
            nlohmann::json matched;
            for (const auto& c : ch_arr) {
                if (c.value("id", "") == sel || c.value("targetNodeId", "") == sel) {
                    matched = c;
                    break;
                }
            }
            if (matched.is_null()) {
                return {
                    {"ok", false},
                    {"error", "Choice '" + sel + "' not available at node '" + cur_id + "'"},
                    {"trace", trace},
                    {"variables", vars},
                    {"currentNodeId", cur_id}
                };
            }
            if (!eval_condition(matched.value("conditionExpr", ""), vars)) {
                return {
                    {"ok", false},
                    {"error", "Condition not met for choice '" + matched.value("label", sel) + "'"},
                    {"trace", trace},
                    {"variables", vars},
                    {"currentNodeId", cur_id}
                };
            }
            apply_effect(matched.value("effectExpr", ""), vars);
            const std::string next_id = matched.value("targetNodeId", "");
            if (!by_id.count(next_id)) {
                return {{"ok", false}, {"error", "Broken targetNodeId: " + next_id}, {"trace", trace}};
            }
            cur_id = next_id;
            trace.push_back(cur_id);
        }
    }

    const auto& final_node = by_id[cur_id];
    nlohmann::json available_choices = nlohmann::json::array();
    if (final_node.contains("choices") && final_node.at("choices").is_array()) {
        for (const auto& c : final_node.at("choices")) {
            nlohmann::json c2 = c;
            c2["unlocked"] = eval_condition(c.value("conditionExpr", ""), vars);
            available_choices.push_back(std::move(c2));
        }
    }

    return {
        {"ok", true},
        {"currentNodeId", cur_id},
        {"currentNode", final_node},
        {"isEnding", final_node.value("isEnding", false)},
        {"trace", trace},
        {"variables", vars},
        {"availableChoices", available_choices}
    };
}

bool export_interactive_story_html(
    const nlohmann::json& story,
    const std::string& out_html_path,
    std::string* err_out) {
    try {
        const std::string title = story.value("title", "DirectStudio 互动影游");
        const std::string story_json = story.dump();
        std::ostringstream html;
        html << "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"UTF-8\">\n"
             << "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\">\n"
             << "<title>" << title << "</title>\n"
             << "<style>\n"
             << "body{margin:0;background:#090b10;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;display:flex;justify-content:center;padding:24px}\n"
             << ".stage{width:min(760px,100%);background:#111622;border:1px solid #263147;border-radius:16px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.5)}\n"
             << ".hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #232d42;padding-bottom:12px;margin-bottom:16px}\n"
             << ".hud{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}\n"
             << ".pill{background:#1b2436;border:1px solid #334155;border-radius:999px;padding:4px 12px;font-size:12px;color:#7dd3fc}\n"
             << ".card{background:#0d121c;border:1px solid #253045;border-radius:12px;padding:20px;margin-bottom:16px}\n"
             << ".spk{font-size:13px;color:#fbbf24;font-weight:700;margin-bottom:6px}\n"
             << ".dlg{font-size:18px;line-height:1.65;margin-bottom:10px}\n"
             << ".prm{font-size:12px;color:#64748b;background:#090d14;padding:8px 10px;border-radius:8px}\n"
             << ".choices{display:flex;flex-direction:column;gap:10px}\n"
             << "button{cursor:pointer;background:#1d4ed8;color:#fff;border:none;border-radius:10px;padding:12px 16px;font-size:15px;text-align:left;transition:.15s}\n"
             << "button:hover{background:#2563eb} button:disabled{background:#1e293b;color:#64748b;cursor:not-allowed}\n"
             << ".restart{background:#334155;margin-top:12px;text-align:center}\n"
             << "</style>\n</head>\n<body>\n<div class=\"stage\">\n"
             << "<div class=\"hdr\"><strong id=\"st-title\"></strong><span id=\"st-badge\" class=\"pill\"></span></div>\n"
             << "<div id=\"hud\" class=\"hud\"></div>\n"
             << "<div class=\"card\"><div id=\"node-title\" style=\"font-size:13px;color:#94a3b8;margin-bottom:8px\"></div>"
             << "<div id=\"spk\" class=\"spk\"></div><div id=\"dlg\" class=\"dlg\"></div><div id=\"prm\" class=\"prm\"></div></div>\n"
             << "<div id=\"choices\" class=\"choices\"></div>\n"
             << "<button class=\"restart\" onclick=\"resetGame()\">重新开始剧情</button>\n"
             << "</div>\n<script>\nconst STORY = " << story_json << ";\n"
             << "let vars = {}, curId = '';\n"
             << "function evalCond(expr){ if(!expr||!expr.trim()) return true; const ops=['>=','<=','==','!=','>','<']; for(const op of ops){ const i=expr.indexOf(op); if(i>=0){ const k=expr.slice(0,i).trim(), r=expr.slice(i+op.length).trim(); const lv=vars[k]; if(typeof lv==='boolean'){ const rb=(r==='true'||r==='1'); return op==='=='?lv===rb:lv!==rb; } const ln=Number(lv), rn=Number(r); if(op==='>=')return ln>=rn; if(op==='<=')return ln<=rn; if(op==='==')return ln===rn; if(op==='!=')return ln!==rn; if(op==='>')return ln>rn; if(op==='<')return ln<rn; } } return !!vars[expr.trim()]; }\n"
             << "function applyEff(expr){ if(!expr) return; for(const raw of expr.split(';')){ const s=raw.trim(); if(!s) continue; if(s.includes('+=')){ const [k,v]=s.split('+='); vars[k.trim()]=Number(vars[k.trim()]||0)+Number(v.trim()); } else if(s.includes('-=')){ const [k,v]=s.split('-='); vars[k.trim()]=Number(vars[k.trim()]||0)-Number(v.trim()); } else if(s.includes('=')){ const [k,v]=s.split('='); const rv=v.trim(); vars[k.trim()]=rv==='true'?true:rv==='false'?false:(isNaN(Number(rv))?rv:Number(rv)); } } }\n"
             << "function resetGame(){ vars={}; (STORY.variables||[]).forEach(v=>{vars[v.key]=v.initialValue;}); curId=STORY.startNodeId||(STORY.nodes[0]&&STORY.nodes[0].id)||''; render(); }\n"
             << "function render(){ const n=(STORY.nodes||[]).find(x=>x.id===curId); if(!n) return; document.getElementById('st-title').textContent=STORY.title||'互动影游'; document.getElementById('st-badge').textContent=n.isEnding?(n.endingTag||'结局'):(n.code||'进行中'); document.getElementById('node-title').textContent=n.title||''; document.getElementById('spk').textContent=n.speaker||''; document.getElementById('dlg').textContent=n.dialogue||''; document.getElementById('prm').textContent=n.prompt||''; const hud=document.getElementById('hud'); hud.innerHTML=''; (STORY.variables||[]).forEach(v=>{ const d=document.createElement('span'); d.className='pill'; d.textContent=v.label+': '+vars[v.key]; hud.appendChild(d); }); const box=document.getElementById('choices'); box.innerHTML=''; (n.choices||[]).forEach(c=>{ const b=document.createElement('button'); const ok=evalCond(c.conditionExpr); b.disabled=!ok; b.textContent=c.label+(ok?'':(' [需条件: '+c.conditionExpr+']')); b.onclick=()=>{ applyEff(c.effectExpr); curId=c.targetNodeId; render(); }; box.appendChild(b); }); }\n"
             << "resetGame();\n</script>\n</body>\n</html>\n";
        write_atomic_ext(directcut::utf8_to_path(out_html_path), html.str());
        return true;
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        return false;
    }
}

// ============================================================================
// 2. Sculta 3D Modeling & Binary glTF 2.0 (.glb)
// ============================================================================

nlohmann::json list_sculta_presets_json() {
    return nlohmann::json::array({
        {
            {"id", "cyber_street_lamp"},
            {"name", "赛博霓虹街灯柱"},
            {"kind", "prop"},
            {"description", "金属底座 + 纤细灯杆 + 发光灯箱头"},
            {"code", "box(0.55, 0.25, 0.55) at=(0, 0.125, 0) mat(color=\"#334155\")\n"
                     "cyl(0.08, 3.2) at=(0, 1.85, 0) mat(color=\"#475569\")\n"
                     "box(0.75, 0.22, 0.35) at=(0.25, 3.45, 0) mat(color=\"#38bdf8\")"}
        },
        {
            {"id", "scifi_airlock_door"},
            {"name", "轨道舱气闸门框"},
            {"kind", "scene"},
            {"description", "双侧装甲门柱 + 顶部过梁 + 状态指示灯条"},
            {"code", "pillar(0.24, 2.6) at=(-1.1, 1.3, 0) mat(color=\"#475569\")\n"
                     "pillar(0.24, 2.6) at=(1.1, 1.3, 0) mat(color=\"#475569\")\n"
                     "box(2.7, 0.38, 0.5) at=(0, 2.75, 0) mat(color=\"#64748b\")\n"
                     "box(1.8, 0.12, 0.15) at=(0, 2.52, 0.22) mat(color=\"#38bdf8\")"}
        },
        {
            {"id", "tang_pavilion_base"},
            {"name", "唐风亭台柱廊基座"},
            {"kind", "scene"},
            {"description", "青石台基 + 四角朱漆圆木柱 + 檐顶盖板"},
            {"code", "box(3.4, 0.35, 3.4) at=(0, 0.175, 0) mat(color=\"#78716c\")\n"
                     "pillar(0.14, 2.4) at=(-1.35, 1.55, -1.35) mat(color=\"#991b1b\")\n"
                     "pillar(0.14, 2.4) at=(1.35, 1.55, -1.35) mat(color=\"#991b1b\")\n"
                     "pillar(0.14, 2.4) at=(-1.35, 1.55, 1.35) mat(color=\"#991b1b\")\n"
                     "pillar(0.14, 2.4) at=(1.35, 1.55, 1.35) mat(color=\"#991b1b\")\n"
                     "cone(2.6, 1.0) at=(0, 3.25, 0) mat(color=\"#334155\")"}
        },
        {
            {"id", "hero_prop_pedestal"},
            {"name", "摄影棚展品陈列台"},
            {"kind", "prop"},
            {"description", "阶梯圆柱底座 + 柔光展品核心球"},
            {"code", "cyl(0.85, 0.2) at=(0, 0.1, 0) mat(color=\"#cbd5e1\")\n"
                     "cyl(0.55, 0.85) at=(0, 0.625, 0) mat(color=\"#94a3b8\")\n"
                     "sphere(0.32) at=(0, 1.37, 0) mat(color=\"#f59e0b\")"}
        },
        {
            {"id", "interior_stage_room"},
            {"name", "室内片场背景墙台"},
            {"kind", "scene"},
            {"description", "宽幅地面舞台 + 后景弧拱墙 + 前景道具桌"},
            {"code", "box(6.0, 0.16, 4.5) at=(0, 0.08, 0) mat(color=\"#334155\")\n"
                     "arch(4.2, 2.8, 0.35) at=(0, 1.56, -1.9) mat(color=\"#475569\")\n"
                     "box(1.4, 0.78, 0.65) at=(0, 0.55, 0.3) mat(color=\"#b45309\")"}
        }
    });
}

std::string detect_external_sculta_cli() {
    if (const char* env_p = std::getenv("DIRECTSTUDIO_SCULTA_EXE"); env_p && *env_p) {
        std::error_code ec;
        if (fs::exists(directcut::utf8_to_path(env_p), ec)) return std::string(env_p);
    }
    const ProcessRunResult pr = run_external_process("where.exe", {"sculta"}, {}, {}, 5, nullptr);
    if (pr.exit_code == 0 && !pr.output.empty()) {
        std::istringstream iss(pr.output);
        std::string first_line;
        if (std::getline(iss, first_line)) {
            first_line = trim_ext(first_line);
            if (!first_line.empty()) return first_line;
        }
    }
    return {};
}

namespace {

struct Vec3f { float x, y, z; };

struct GlbMeshBuilder {
    std::vector<float> positions;
    std::vector<float> normals;
    std::vector<uint32_t> indices;
    std::array<float, 4> base_color{0.7f, 0.75f, 0.82f, 1.0f};
    std::string name;

    void push_tri(const Vec3f& a, const Vec3f& b, const Vec3f& c, const Vec3f& n) {
        const uint32_t base = static_cast<uint32_t>(positions.size() / 3);
        for (const Vec3f& v : {a, b, c}) {
            positions.push_back(v.x);
            positions.push_back(v.y);
            positions.push_back(v.z);
            normals.push_back(n.x);
            normals.push_back(n.y);
            normals.push_back(n.z);
        }
        indices.push_back(base);
        indices.push_back(base + 1);
        indices.push_back(base + 2);
    }

    void push_quad(const Vec3f& a, const Vec3f& b, const Vec3f& c, const Vec3f& d, const Vec3f& n) {
        push_tri(a, b, c, n);
        push_tri(a, c, d, n);
    }
};

std::array<float, 4> parse_hex_color(const std::string& hex) {
    std::string h = hex;
    if (!h.empty() && h[0] == '#') h.erase(0, 1);
    if (h.size() == 6) {
        try {
            const unsigned int rgb = static_cast<unsigned int>(std::stoul(h, nullptr, 16));
            return {
                static_cast<float>((rgb >> 16) & 0xFF) / 255.0f,
                static_cast<float>((rgb >> 8) & 0xFF) / 255.0f,
                static_cast<float>(rgb & 0xFF) / 255.0f,
                1.0f
            };
        } catch (...) {}
    }
    return {0.72f, 0.76f, 0.84f, 1.0f};
}

std::vector<float> parse_paren_nums(const std::string& s, size_t open_paren_pos) {
    std::vector<float> vals;
    const size_t close_pos = s.find(')', open_paren_pos);
    if (close_pos == std::string::npos) return vals;
    std::istringstream iss(s.substr(open_paren_pos + 1, close_pos - open_paren_pos - 1));
    std::string tok;
    while (std::getline(iss, tok, ',')) {
        try {
            vals.push_back(std::stof(trim_ext(tok)));
        } catch (...) {}
    }
    return vals;
}

void add_box_mesh(GlbMeshBuilder& m, float w, float h, float d, float tx, float ty, float tz) {
    const float hx = w * 0.5f, hy = h * 0.5f, hz = d * 0.5f;
    auto pt = [&](float x, float y, float z) -> Vec3f { return {x + tx, y + ty, z + tz}; };
    // +Z front
    m.push_quad(pt(-hx, -hy, hz), pt(hx, -hy, hz), pt(hx, hy, hz), pt(-hx, hy, hz), {0, 0, 1});
    // -Z back
    m.push_quad(pt(hx, -hy, -hz), pt(-hx, -hy, -hz), pt(-hx, hy, -hz), pt(hx, hy, -hz), {0, 0, -1});
    // +X right
    m.push_quad(pt(hx, -hy, hz), pt(hx, -hy, -hz), pt(hx, hy, -hz), pt(hx, hy, hz), {1, 0, 0});
    // -X left
    m.push_quad(pt(-hx, -hy, -hz), pt(-hx, -hy, hz), pt(-hx, hy, hz), pt(-hx, hy, -hz), {-1, 0, 0});
    // +Y top
    m.push_quad(pt(-hx, hy, hz), pt(hx, hy, hz), pt(hx, hy, -hz), pt(-hx, hy, -hz), {0, 1, 0});
    // -Y bottom
    m.push_quad(pt(-hx, -hy, -hz), pt(hx, -hy, -hz), pt(hx, -hy, hz), pt(-hx, -hy, hz), {0, -1, 0});
}

void add_cyl_mesh(GlbMeshBuilder& m, float r, float h, float tx, float ty, float tz, int segs = 16) {
    const float hy = h * 0.5f;
    const float pi2 = 6.283185307f;
    for (int i = 0; i < segs; ++i) {
        const float a0 = pi2 * static_cast<float>(i) / static_cast<float>(segs);
        const float a1 = pi2 * static_cast<float>(i + 1) / static_cast<float>(segs);
        const float c0 = std::cos(a0), s0 = std::sin(a0);
        const float c1 = std::cos(a1), s1 = std::sin(a1);
        const float nx = std::cos((a0 + a1) * 0.5f), nz = std::sin((a0 + a1) * 0.5f);
        m.push_quad(
            {tx + r * c0, ty - hy, tz + r * s0},
            {tx + r * c1, ty - hy, tz + r * s1},
            {tx + r * c1, ty + hy, tz + r * s1},
            {tx + r * c0, ty + hy, tz + r * s0},
            {nx, 0.0f, nz});
        m.push_tri({tx, ty + hy, tz}, {tx + r * c0, ty + hy, tz + r * s0}, {tx + r * c1, ty + hy, tz + r * s1}, {0, 1, 0});
        m.push_tri({tx, ty - hy, tz}, {tx + r * c1, ty - hy, tz + r * s1}, {tx + r * c0, ty - hy, tz + r * s0}, {0, -1, 0});
    }
}

void add_cone_mesh(GlbMeshBuilder& m, float r, float h, float tx, float ty, float tz, int segs = 16) {
    const float hy = h * 0.5f;
    const float pi2 = 6.283185307f;
    for (int i = 0; i < segs; ++i) {
        const float a0 = pi2 * static_cast<float>(i) / static_cast<float>(segs);
        const float a1 = pi2 * static_cast<float>(i + 1) / static_cast<float>(segs);
        const float c0 = std::cos(a0), s0 = std::sin(a0);
        const float c1 = std::cos(a1), s1 = std::sin(a1);
        const float nx = std::cos((a0 + a1) * 0.5f), nz = std::sin((a0 + a1) * 0.5f);
        m.push_tri(
            {tx + r * c0, ty - hy, tz + r * s0},
            {tx + r * c1, ty - hy, tz + r * s1},
            {tx, ty + hy, tz},
            {nx, 0.45f, nz});
        m.push_tri({tx, ty - hy, tz}, {tx + r * c1, ty - hy, tz + r * s1}, {tx + r * c0, ty - hy, tz + r * s0}, {0, -1, 0});
    }
}

void add_sphere_mesh(GlbMeshBuilder& m, float r, float tx, float ty, float tz, int stacks = 8, int slices = 14) {
    const float pi = 3.141592654f;
    for (int i = 0; i < stacks; ++i) {
        const float p0 = pi * static_cast<float>(i) / static_cast<float>(stacks);
        const float p1 = pi * static_cast<float>(i + 1) / static_cast<float>(stacks);
        for (int j = 0; j < slices; ++j) {
            const float t0 = 2.0f * pi * static_cast<float>(j) / static_cast<float>(slices);
            const float t1 = 2.0f * pi * static_cast<float>(j + 1) / static_cast<float>(slices);
            auto sp = [&](float p, float t) -> Vec3f {
                return {tx + r * std::sin(p) * std::cos(t), ty + r * std::cos(p), tz + r * std::sin(p) * std::sin(t)};
            };
            const Vec3f v00 = sp(p0, t0), v10 = sp(p1, t0), v11 = sp(p1, t1), v01 = sp(p0, t1);
            const float pm = (p0 + p1) * 0.5f, tm = (t0 + t1) * 0.5f;
            const Vec3f n{std::sin(pm) * std::cos(tm), std::cos(pm), std::sin(pm) * std::sin(tm)};
            m.push_quad(v00, v10, v11, v01, n);
        }
    }
}

} // namespace

bool compile_sculta_pipe_to_glb(
    const std::string& code,
    const std::string& model_name,
    const std::string& out_glb_path,
    int* out_vertex_count,
    int* out_tri_count,
    size_t* out_bytes,
    std::string* err_out) {
    std::vector<GlbMeshBuilder> meshes;
    std::istringstream iss(code);
    std::string line;
    int part_idx = 0;
    while (std::getline(iss, line)) {
        const std::string clean = trim_ext(line);
        if (clean.empty() || clean[0] == '#' || (clean.size() >= 2 && clean[0] == '/' && clean[1] == '/')) continue;
        const std::string low = lower_ascii_ext(clean);

        float tx = 0.0f, ty = 0.0f, tz = 0.0f;
        if (const size_t at_pos = low.find("at="); at_pos != std::string::npos) {
            if (const size_t op = clean.find('(', at_pos); op != std::string::npos) {
                const auto v = parse_paren_nums(clean, op);
                if (v.size() >= 3) { tx = v[0]; ty = v[1]; tz = v[2]; }
            }
        }
        std::array<float, 4> color{0.72f, 0.76f, 0.84f, 1.0f};
        if (const size_t mat_pos = low.find("mat("); mat_pos != std::string::npos) {
            const size_t hp = clean.find('#', mat_pos);
            if (hp != std::string::npos && hp + 7 <= clean.size()) {
                color = parse_hex_color(clean.substr(hp, 7));
            }
        }

        GlbMeshBuilder m;
        m.base_color = color;
        m.name = "part_" + std::to_string(++part_idx);

        if (low.rfind("box(", 0) == 0) {
            const auto p = parse_paren_nums(clean, 3);
            const float w = p.size() >= 1 ? std::max(0.05f, p[0]) : 1.0f;
            const float h = p.size() >= 2 ? std::max(0.05f, p[1]) : 1.0f;
            const float d = p.size() >= 3 ? std::max(0.05f, p[2]) : 1.0f;
            add_box_mesh(m, w, h, d, tx, ty, tz);
        } else if (low.rfind("cyl(", 0) == 0 || low.rfind("pillar(", 0) == 0) {
            const size_t op = clean.find('(');
            const auto p = parse_paren_nums(clean, op);
            const float r = p.size() >= 1 ? std::max(0.02f, p[0]) : 0.25f;
            const float h = p.size() >= 2 ? std::max(0.05f, p[1]) : 1.5f;
            add_cyl_mesh(m, r, h, tx, ty, tz);
        } else if (low.rfind("cone(", 0) == 0) {
            const auto p = parse_paren_nums(clean, 4);
            const float r = p.size() >= 1 ? std::max(0.05f, p[0]) : 0.8f;
            const float h = p.size() >= 2 ? std::max(0.05f, p[1]) : 1.2f;
            add_cone_mesh(m, r, h, tx, ty, tz);
        } else if (low.rfind("sphere(", 0) == 0) {
            const auto p = parse_paren_nums(clean, 6);
            const float r = p.size() >= 1 ? std::max(0.04f, p[0]) : 0.5f;
            add_sphere_mesh(m, r, tx, ty, tz);
        } else if (low.rfind("arch(", 0) == 0) {
            const auto p = parse_paren_nums(clean, 4);
            const float w = p.size() >= 1 ? std::max(0.4f, p[0]) : 3.0f;
            const float h = p.size() >= 2 ? std::max(0.4f, p[1]) : 2.5f;
            const float d = p.size() >= 3 ? std::max(0.1f, p[2]) : 0.35f;
            add_box_mesh(m, d, h, d, tx - w * 0.45f, ty, tz);
            add_box_mesh(m, d, h, d, tx + w * 0.45f, ty, tz);
            add_box_mesh(m, w, d * 1.1f, d * 1.1f, tx, ty + h * 0.5f, tz);
        } else {
            add_box_mesh(m, 1.0f, 1.0f, 1.0f, tx, ty, tz);
        }
        meshes.push_back(std::move(m));
    }

    if (meshes.empty()) {
        GlbMeshBuilder def;
        def.name = model_name.empty() ? "sculta_box" : model_name;
        add_box_mesh(def, 1.0f, 1.0f, 1.0f, 0.0f, 0.5f, 0.0f);
        meshes.push_back(std::move(def));
    }

    std::string bin_buf;
    nlohmann::json buffer_views = nlohmann::json::array();
    nlohmann::json accessors = nlohmann::json::array();
    nlohmann::json gltf_materials = nlohmann::json::array();
    nlohmann::json gltf_meshes = nlohmann::json::array();
    nlohmann::json gltf_nodes = nlohmann::json::array();
    nlohmann::json scene_nodes = nlohmann::json::array();

    auto append_bytes = [&](const void* ptr, size_t len) -> size_t {
        while (bin_buf.size() % 4 != 0) bin_buf.push_back('\0');
        const size_t offset = bin_buf.size();
        bin_buf.append(reinterpret_cast<const char*>(ptr), len);
        return offset;
    };

    int total_verts = 0;
    int total_tris = 0;

    for (size_t mi = 0; mi < meshes.size(); ++mi) {
        const auto& m = meshes[mi];
        const int v_count = static_cast<int>(m.positions.size() / 3);
        const int i_count = static_cast<int>(m.indices.size());
        total_verts += v_count;
        total_tris += i_count / 3;

        float min_x = m.positions[0], min_y = m.positions[1], min_z = m.positions[2];
        float max_x = min_x, max_y = min_y, max_z = min_z;
        for (size_t k = 0; k + 2 < m.positions.size(); k += 3) {
            min_x = std::min(min_x, m.positions[k]);     max_x = std::max(max_x, m.positions[k]);
            min_y = std::min(min_y, m.positions[k + 1]); max_y = std::max(max_y, m.positions[k + 1]);
            min_z = std::min(min_z, m.positions[k + 2]); max_z = std::max(max_z, m.positions[k + 2]);
        }

        const size_t pos_off = append_bytes(m.positions.data(), m.positions.size() * sizeof(float));
        const size_t pos_len = m.positions.size() * sizeof(float);
        const size_t bv_pos = buffer_views.size();
        buffer_views.push_back({{"buffer", 0}, {"byteOffset", pos_off}, {"byteLength", pos_len}, {"target", 34962}});

        const size_t norm_off = append_bytes(m.normals.data(), m.normals.size() * sizeof(float));
        const size_t norm_len = m.normals.size() * sizeof(float);
        const size_t bv_norm = buffer_views.size();
        buffer_views.push_back({{"buffer", 0}, {"byteOffset", norm_off}, {"byteLength", norm_len}, {"target", 34962}});

        const size_t idx_off = append_bytes(m.indices.data(), m.indices.size() * sizeof(uint32_t));
        const size_t idx_len = m.indices.size() * sizeof(uint32_t);
        const size_t bv_idx = buffer_views.size();
        buffer_views.push_back({{"buffer", 0}, {"byteOffset", idx_off}, {"byteLength", idx_len}, {"target", 34963}});

        const size_t acc_pos = accessors.size();
        accessors.push_back({
            {"bufferView", bv_pos}, {"componentType", 5126}, {"count", v_count}, {"type", "VEC3"},
            {"min", {min_x, min_y, min_z}}, {"max", {max_x, max_y, max_z}}
        });
        const size_t acc_norm = accessors.size();
        accessors.push_back({{"bufferView", bv_norm}, {"componentType", 5126}, {"count", v_count}, {"type", "VEC3"}});
        const size_t acc_idx = accessors.size();
        accessors.push_back({{"bufferView", bv_idx}, {"componentType", 5125}, {"count", i_count}, {"type", "SCALAR"}});

        gltf_materials.push_back({
            {"name", m.name + "_mat"},
            {"pbrMetallicRoughness", {
                {"baseColorFactor", {m.base_color[0], m.base_color[1], m.base_color[2], m.base_color[3]}},
                {"metallicFactor", 0.15},
                {"roughnessFactor", 0.65}
            }}
        });
        gltf_meshes.push_back({
            {"name", m.name},
            {"primitives", nlohmann::json::array({{
                {"attributes", {{"POSITION", acc_pos}, {"NORMAL", acc_norm}}},
                {"indices", acc_idx},
                {"material", mi}
            }})}
        });
        gltf_nodes.push_back({{"name", m.name}, {"mesh", mi}});
        scene_nodes.push_back(mi);
    }

    while (bin_buf.size() % 4 != 0) bin_buf.push_back('\0');

    const nlohmann::json gltf = {
        {"asset", {{"version", "2.0"}, {"generator", "DirectStudio Sculta-Pipe Compiler"}}},
        {"scene", 0},
        {"scenes", nlohmann::json::array({{{"name", model_name.empty() ? "ScultaScene" : model_name}, {"nodes", scene_nodes}}})},
        {"nodes", gltf_nodes},
        {"meshes", gltf_meshes},
        {"materials", gltf_materials},
        {"buffers", nlohmann::json::array({{{"byteLength", bin_buf.size()}}})},
        {"bufferViews", buffer_views},
        {"accessors", accessors}
    };

    std::string json_str = gltf.dump();
    while (json_str.size() % 4 != 0) json_str.push_back(' ');

    const uint32_t magic = 0x46546C67U; // "glTF"
    const uint32_t version = 2U;
    const uint32_t json_len = static_cast<uint32_t>(json_str.size());
    const uint32_t json_type = 0x4E4F534AU; // "JSON"
    const uint32_t bin_len = static_cast<uint32_t>(bin_buf.size());
    const uint32_t bin_type = 0x004E4942U; // "BIN\0"
    const uint32_t total_len = 12U + 8U + json_len + 8U + bin_len;

    std::string out_glb;
    out_glb.reserve(total_len);
    auto append_u32 = [&](uint32_t v) {
        out_glb.append(reinterpret_cast<const char*>(&v), 4);
    };
    append_u32(magic);
    append_u32(version);
    append_u32(total_len);
    append_u32(json_len);
    append_u32(json_type);
    out_glb.append(json_str);
    append_u32(bin_len);
    append_u32(bin_type);
    out_glb.append(bin_buf);

    try {
        write_atomic_ext(directcut::utf8_to_path(out_glb_path), out_glb);
        if (out_vertex_count) *out_vertex_count = total_verts;
        if (out_tri_count) *out_tri_count = total_tris;
        if (out_bytes) *out_bytes = out_glb.size();
        return true;
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        return false;
    }
}

bool inspect_glb_file(
    const std::string& glb_path,
    int* out_vertex_count,
    int* out_tri_count,
    size_t* out_bytes,
    std::string* err_out) {
    std::ifstream ifs(directcut::utf8_to_path(glb_path), std::ios::binary);
    if (!ifs.is_open()) {
        if (err_out) *err_out = "Cannot open .glb file: " + glb_path;
        return false;
    }
    const std::string raw((std::istreambuf_iterator<char>(ifs)), std::istreambuf_iterator<char>());
    if (raw.size() < 20) {
        if (err_out) *err_out = "Invalid .glb file (too short)";
        return false;
    }
    uint32_t magic = 0, ver = 0, total = 0, jlen = 0, jtype = 0;
    std::memcpy(&magic, raw.data(), 4);
    std::memcpy(&ver, raw.data() + 4, 4);
    std::memcpy(&total, raw.data() + 8, 4);
    std::memcpy(&jlen, raw.data() + 12, 4);
    std::memcpy(&jtype, raw.data() + 16, 4);
    if (magic != 0x46546C67U || ver != 2U || jtype != 0x4E4F534AU || 20U + jlen > raw.size()) {
        if (err_out) *err_out = "Invalid glTF 2.0 binary header";
        return false;
    }
    int verts = 0, tris = 0;
    try {
        const auto j = nlohmann::json::parse(raw.substr(20, jlen));
        if (j.contains("meshes") && j.at("meshes").is_array() && j.contains("accessors") && j.at("accessors").is_array()) {
            const auto& acc = j.at("accessors");
            for (const auto& m : j.at("meshes")) {
                if (!m.contains("primitives") || !m.at("primitives").is_array()) continue;
                for (const auto& p : m.at("primitives")) {
                    if (p.contains("attributes") && p.at("attributes").contains("POSITION")) {
                        const size_t idx = p.at("attributes").at("POSITION").get<size_t>();
                        if (idx < acc.size()) verts += acc[idx].value("count", 0);
                    }
                    if (p.contains("indices") && p.at("indices").is_number_unsigned()) {
                        const size_t idx = p.at("indices").get<size_t>();
                        if (idx < acc.size()) tris += acc[idx].value("count", 0) / 3;
                    }
                }
            }
        }
    } catch (const std::exception& e) {
        if (err_out) *err_out = std::string("Invalid .glb JSON chunk: ") + e.what();
        return false;
    }
    if (out_vertex_count) *out_vertex_count = verts;
    if (out_tri_count) *out_tri_count = tris;
    if (out_bytes) *out_bytes = raw.size();
    return true;
}

// ============================================================================
// 3. Multi-Language Localization
// ============================================================================

std::string default_locale_label(const std::string& locale) {
    const std::string k = lower_ascii_ext(locale);
    if (k == "zh-cn" || k == "zh") return "简体中文 (原声)";
    if (k == "en-us" || k == "en") return "English (US)";
    if (k == "ja-jp" || k == "ja") return "日本語";
    if (k == "ko-kr" || k == "ko") return "한국어";
    if (k == "es-es" || k == "es") return "Español";
    return locale;
}

namespace {

std::string translate_stub_line(const std::string& src, const std::string& locale, const std::string& shot_code) {
    if (src.empty()) return {};
    const std::string k = lower_ascii_ext(locale);
    if (k == "zh-cn" || k == "zh") return src;
    if (k == "en-us" || k == "en") return "[EN " + shot_code + "] " + src;
    if (k == "ja-jp" || k == "ja") return "[JA " + shot_code + "] " + src;
    if (k == "ko-kr" || k == "ko") return "[KO " + shot_code + "] " + src;
    if (k == "es-es" || k == "es") return "[ES " + shot_code + "] " + src;
    return "[" + locale + " " + shot_code + "] " + src;
}

} // namespace

nlohmann::json auto_init_locale_entry(
    const StudioProject& proj,
    const std::string& locale,
    const std::string& custom_label) {
    nlohmann::json lines = nlohmann::json::array();
    for (const auto& s : proj.shots) {
        const std::string src = !s.dialogue.empty() ? s.dialogue : s.title;
        lines.push_back({
            {"shotId", s.id},
            {"shotCode", s.code},
            {"speaker", s.speaker.empty() ? "旁白" : s.speaker},
            {"sourceText", src},
            {"translatedText", translate_stub_line(src, locale, s.code)},
            {"lipSynced", false}
        });
    }
    return {
        {"locale", locale},
        {"label", custom_label.empty() ? default_locale_label(locale) : custom_label},
        {"lines", std::move(lines)},
        {"updatedAt", current_iso8601_utc()}
    };
}

nlohmann::json upsert_locale_in_state(
    const nlohmann::json& current_loc_state,
    const StudioProject& proj,
    const nlohmann::json& args) {
    nlohmann::json st = (current_loc_state.is_object() && current_loc_state.contains("locales"))
        ? current_loc_state
        : nlohmann::json{{"sourceLocale", "zh-CN"}, {"locales", nlohmann::json::array()}};

    const std::string loc = args.value("locale", "en-US");
    const std::string label = args.value("label", "");
    nlohmann::json& locales = st["locales"];

    int found_idx = -1;
    for (size_t i = 0; i < locales.size(); ++i) {
        if (lower_ascii_ext(locales[i].value("locale", "")) == lower_ascii_ext(loc)) {
            found_idx = static_cast<int>(i);
            break;
        }
    }
    if (found_idx < 0) {
        locales.push_back(auto_init_locale_entry(proj, loc, label));
        found_idx = static_cast<int>(locales.size() - 1);
    }
    nlohmann::json& entry = locales[static_cast<size_t>(found_idx)];
    if (!label.empty()) entry["label"] = label;

    if (args.contains("lines") && args.at("lines").is_array()) {
        // Merge by shotId or replace
        nlohmann::json incoming = args.at("lines");
        if (!entry.contains("lines") || !entry["lines"].is_array() || entry["lines"].empty()) {
            entry["lines"] = incoming;
        } else {
            for (const auto& inc : incoming) {
                if (!inc.is_object()) continue;
                const std::string sid = inc.value("shotId", "");
                bool updated = false;
                for (auto& ex : entry["lines"]) {
                    if (!sid.empty() && ex.value("shotId", "") == sid) {
                        for (auto it = inc.begin(); it != inc.end(); ++it) ex[it.key()] = it.value();
                        updated = true;
                        break;
                    }
                }
                if (!updated) entry["lines"].push_back(inc);
            }
        }
    }

    if (args.contains("shotId") && args.at("shotId").is_string()) {
        const std::string sid = args.at("shotId").get<std::string>();
        for (auto& ln : entry["lines"]) {
            if (ln.value("shotId", "") == sid) {
                if (args.contains("speaker") && args.at("speaker").is_string()) ln["speaker"] = args.at("speaker");
                if (args.contains("translatedText") && args.at("translatedText").is_string()) {
                    ln["translatedText"] = args.at("translatedText");
                }
                break;
            }
        }
    }

    entry["updatedAt"] = current_iso8601_utc();
    st["updatedAt"] = current_iso8601_utc();
    return st;
}

nlohmann::json export_localization_srt_files(
    const StudioProject& proj,
    const nlohmann::json& loc_state,
    const std::string& output_dir,
    const std::string& filter_locale) {
    nlohmann::json exported = nlohmann::json::array();
    if (!loc_state.is_object() || !loc_state.contains("locales") || !loc_state.at("locales").is_array()) {
        return exported;
    }

    std::unordered_map<std::string, std::pair<double, double>> shot_timings;
    double cursor = 0.0;
    for (const auto& s : proj.shots) {
        double dur = 0.0;
        if (const auto* tk = s.resolved_take(); tk && tk->duration_sec > 0.05) dur = tk->duration_sec;
        else dur = std::max(0.5, static_cast<double>(std::max(5, s.frames)) / std::max(1.0, s.fps));
        shot_timings[s.id] = {cursor, cursor + dur};
        cursor += dur;
    }

    const fs::path base_dir = directcut::utf8_to_path(output_dir);
    std::error_code ec;
    fs::create_directories(base_dir, ec);

    for (const auto& loc_entry : loc_state.at("locales")) {
        const std::string loc = loc_entry.value("locale", "");
        if (loc.empty()) continue;
        if (!filter_locale.empty() && lower_ascii_ext(filter_locale) != lower_ascii_ext(loc)) continue;

        std::ostringstream srt;
        int idx = 1;
        double fallback_cur = 0.0;
        if (loc_entry.contains("lines") && loc_entry.at("lines").is_array()) {
            for (const auto& ln : loc_entry.at("lines")) {
                const std::string text = trim_ext(ln.value("translatedText", ln.value("sourceText", "")));
                if (text.empty()) continue;
                const std::string sid = ln.value("shotId", "");
                double st_s = fallback_cur;
                double ed_s = fallback_cur + 2.5;
                if (auto it = shot_timings.find(sid); it != shot_timings.end()) {
                    st_s = it->second.first;
                    ed_s = it->second.second;
                } else {
                    fallback_cur = ed_s;
                }
                srt << idx++ << "\n"
                    << format_srt_ts_ext(st_s) << " --> " << format_srt_ts_ext(std::max(st_s + 0.1, ed_s)) << "\n"
                    << text << "\n\n";
            }
        }
        const std::string srt_path = directcut::path_to_utf8(base_dir / ("subtitles_" + loc + ".srt"));
        write_atomic_ext(directcut::utf8_to_path(srt_path), srt.str());
        exported.push_back({
            {"locale", loc},
            {"label", loc_entry.value("label", default_locale_label(loc))},
            {"srtPath", srt_path},
            {"cueCount", idx - 1}
        });
    }
    return exported;
}

} // namespace directstudio
