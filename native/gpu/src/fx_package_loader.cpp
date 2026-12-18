// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

#include "directcut/fx_package_loader.hpp"

#include "directcut/gpu_compositor.hpp"
#include "directcut/room_io.hpp"
#include "directcut/types.hpp"

#include <algorithm>
#include <array>
#include <atomic>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <limits>
#include <map>
#include <memory>
#include <mutex>
#include <set>
#include <sstream>
#include <string>
#include <string_view>
#include <vector>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#elif defined(__APPLE__)
#include <dlfcn.h>
#include <mach-o/dyld.h>
#else
#include <dlfcn.h>
#include <unistd.h>
#endif

namespace fs = std::filesystem;

namespace directcut {

namespace {

constexpr uintmax_t kMaxTomlBytes = 256u * 1024u;
constexpr uintmax_t kMaxWgslBytes = 512u * 1024u;
constexpr size_t kMaxFfmpegChainBytes = 4096u;

std::string get_env_var(const char* name) {
    if (!name || !*name) return {};
#ifdef _WIN32
    char* val = nullptr;
    size_t len = 0;
    if (_dupenv_s(&val, &len, name) == 0 && val) {
        std::string out(val);
        std::free(val);
        return out;
    }
    return {};
#else
    if (const char* v = std::getenv(name); v && *v) {
        return std::string(v);
    }
    return {};
#endif
}

fs::path get_executable_dir() {
#ifdef _WIN32
    std::wstring buf(32768, L'\0');
    const DWORD n = GetModuleFileNameW(nullptr, buf.data(), static_cast<DWORD>(buf.size()));
    if (n > 0 && n < buf.size()) {
        buf.resize(n);
        return fs::path(buf).parent_path();
    }
    return {};
#elif defined(__APPLE__)
    uint32_t size = 0;
    _NSGetExecutablePath(nullptr, &size);
    if (size > 0) {
        std::string buf(size, '\0');
        if (_NSGetExecutablePath(buf.data(), &size) == 0) {
            std::error_code ec;
            auto p = fs::weakly_canonical(fs::path(buf.c_str()), ec);
            return ec ? fs::path(buf.c_str()).parent_path() : p.parent_path();
        }
    }
    return {};
#else
    std::string buf(4096, '\0');
    const ssize_t n = readlink("/proc/self/exe", buf.data(), buf.size() - 1);
    if (n > 0) {
        buf.resize(static_cast<size_t>(n));
        return fs::path(buf).parent_path();
    }
    return {};
#endif
}

fs::path get_current_module_dir() {
    static const int kModuleAnchor = 0;
#ifdef _WIN32
    HMODULE hmod = nullptr;
    if (GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            reinterpret_cast<LPCWSTR>(&kModuleAnchor),
            &hmod) && hmod) {
        std::wstring buf(32768, L'\0');
        const DWORD n = GetModuleFileNameW(hmod, buf.data(), static_cast<DWORD>(buf.size()));
        if (n > 0 && n < buf.size()) {
            buf.resize(n);
            return fs::path(buf).parent_path();
        }
    }
    return {};
#else
    Dl_info info{};
    if (dladdr(&kModuleAnchor, &info) != 0 && info.dli_fname && *info.dli_fname) {
        std::error_code ec;
        auto p = fs::weakly_canonical(fs::path(info.dli_fname), ec);
        return ec ? fs::path(info.dli_fname).parent_path() : p.parent_path();
    }
    return {};
#endif
}

std::string strip_pkg_prefix(const std::string& id_or_kind) {
    if (id_or_kind.rfind("pkg:", 0) == 0) {
        return id_or_kind.substr(4);
    }
    return id_or_kind;
}

std::string to_lower_ascii(std::string s) {
    for (char& ch : s) {
        if (static_cast<unsigned char>(ch) < 0x80) {
            ch = static_cast<char>(std::tolower(static_cast<unsigned char>(ch)));
        }
    }
    return s;
}

std::string canonical_dir_key(const fs::path& p) {
    std::error_code ec;
    fs::path norm = fs::weakly_canonical(p, ec);
    if (ec) norm = p.lexically_normal();
    std::string s = path_to_generic_utf8(norm);
    while (s.size() > 1 && s.back() == '/') s.pop_back();
#ifdef _WIN32
    s = to_lower_ascii(std::move(s));
#endif
    return s;
}

bool read_file_bounded(const fs::path& file_path, uintmax_t max_bytes, std::string& out, std::string& err) {
    std::error_code ec;
    if (!fs::exists(file_path, ec) || ec) {
        err = "File does not exist: " + path_to_utf8(file_path);
        return false;
    }
    if (!fs::is_regular_file(file_path, ec) || ec) {
        err = "Path is not a regular file: " + path_to_utf8(file_path);
        return false;
    }
    const uintmax_t sz = fs::file_size(file_path, ec);
    if (ec) {
        err = "Cannot stat file size: " + path_to_utf8(file_path);
        return false;
    }
    if (sz == 0) {
        err = "File is empty: " + path_to_utf8(file_path);
        return false;
    }
    if (sz > max_bytes) {
        err = "File exceeds maximum allowed size (" + std::to_string(max_bytes) + " bytes): " + path_to_utf8(file_path);
        return false;
    }
    std::ifstream ifs(file_path, std::ios::binary);
    if (!ifs) {
        err = "Cannot open file for reading: " + path_to_utf8(file_path);
        return false;
    }
    out.resize(static_cast<size_t>(sz));
    if (!ifs.read(out.data(), static_cast<std::streamsize>(sz))) {
        err = "Failed reading file: " + path_to_utf8(file_path);
        out.clear();
        return false;
    }
    return true;
}

// ============================================================================
// Pure C++20 TOML Subset Parser
// Supports [section], [section.subtable], [[array_of_tables]], subtables under
// array-of-tables (e.g. [[fixture]] + [fixture.params]), basic/multiline/literal
// strings, ints, floats, bools, arrays, inline tables, and # comments.
// ============================================================================

struct TomlValue {
    enum class Type { String, Int, Double, Bool, Table, Array } type = Type::Table;
    std::string str_val;
    int64_t int_val = 0;
    double dbl_val = 0.0;
    bool bool_val = false;
    std::map<std::string, TomlValue> table_val;
    std::vector<TomlValue> array_val;

    static TomlValue make_table() {
        TomlValue v;
        v.type = Type::Table;
        return v;
    }

    static TomlValue make_array() {
        TomlValue v;
        v.type = Type::Array;
        return v;
    }

    const TomlValue* find(const std::string& key) const {
        if (type != Type::Table) return nullptr;
        auto it = table_val.find(key);
        return (it == table_val.end()) ? nullptr : &it->second;
    }

    bool as_string(std::string& out) const {
        if (type != Type::String) return false;
        out = str_val;
        return true;
    }

    bool as_double(double& out) const {
        if (type == Type::Double && std::isfinite(dbl_val)) {
            out = dbl_val;
            return true;
        }
        if (type == Type::Int) {
            out = static_cast<double>(int_val);
            return true;
        }
        if (type == Type::Bool) {
            out = bool_val ? 1.0 : 0.0;
            return true;
        }
        return false;
    }

    bool as_int(int64_t& out) const {
        if (type == Type::Int) {
            out = int_val;
            return true;
        }
        return false;
    }

    bool as_bool(bool& out) const {
        if (type == Type::Bool) {
            out = bool_val;
            return true;
        }
        return false;
    }
};

class TomlParser {
public:
    explicit TomlParser(std::string_view src) : src_(src) {
        // Strip UTF-8 BOM if present.
        if (src_.size() >= 3 &&
            static_cast<unsigned char>(src_[0]) == 0xEF &&
            static_cast<unsigned char>(src_[1]) == 0xBB &&
            static_cast<unsigned char>(src_[2]) == 0xBF) {
            pos_ = 3;
        }
    }

    bool parse(TomlValue& root, std::string& out_error) {
        root = TomlValue::make_table();
        TomlValue* current = &root;

        while (true) {
            skip_ws_and_comments(true);
            if (eof()) break;

            const char ch = peek();
            if (ch == '[') {
                const bool is_array_table = (pos_ + 1 < src_.size() && src_[pos_ + 1] == '[');
                advance(is_array_table ? 2 : 1);
                skip_inline_ws();

                std::vector<std::string> path;
                if (!parse_key_path(path)) {
                    out_error = make_error("invalid table header key");
                    return false;
                }
                skip_inline_ws();
                if (is_array_table) {
                    if (pos_ + 1 >= src_.size() || src_[pos_] != ']' || src_[pos_ + 1] != ']') {
                        out_error = make_error("expected ']]' closing array-of-tables header");
                        return false;
                    }
                    advance(2);
                } else {
                    if (eof() || peek() != ']') {
                        out_error = make_error("expected ']' closing table header");
                        return false;
                    }
                    advance(1);
                }
                if (!consume_end_of_line()) {
                    out_error = make_error("unexpected trailing characters after table header");
                    return false;
                }

                current = navigate_table_header(root, path, is_array_table, out_error);
                if (!current) return false;
            } else {
                std::vector<std::string> key_path;
                if (!parse_key_path(key_path)) {
                    out_error = make_error("expected key name");
                    return false;
                }
                skip_inline_ws();
                if (eof() || peek() != '=') {
                    out_error = make_error("expected '=' after key");
                    return false;
                }
                advance(1);
                skip_inline_ws();

                TomlValue val;
                if (!parse_value(val, out_error)) {
                    return false;
                }
                if (!consume_end_of_line()) {
                    out_error = make_error("unexpected trailing characters after value");
                    return false;
                }
                if (!assign_key_path(*current, key_path, std::move(val), out_error)) {
                    return false;
                }
            }
        }
        return true;
    }

private:
    std::string_view src_;
    size_t pos_ = 0;
    int line_ = 1;

    bool eof() const { return pos_ >= src_.size(); }
    char peek() const { return pos_ < src_.size() ? src_[pos_] : '\0'; }

    void advance(size_t n = 1) {
        for (size_t i = 0; i < n && pos_ < src_.size(); ++i) {
            if (src_[pos_] == '\n') ++line_;
            ++pos_;
        }
    }

    std::string make_error(const std::string& msg) const {
        return "TOML line " + std::to_string(line_) + ": " + msg;
    }

    void skip_inline_ws() {
        while (!eof() && (peek() == ' ' || peek() == '\t')) {
            advance();
        }
    }

    void skip_ws_and_comments(bool allow_newlines) {
        while (!eof()) {
            const char c = peek();
            if (c == ' ' || c == '\t') {
                advance();
            } else if (allow_newlines && (c == '\r' || c == '\n')) {
                advance();
            } else if (c == '#') {
                while (!eof() && peek() != '\n') advance();
            } else {
                break;
            }
        }
    }

    bool consume_end_of_line() {
        skip_inline_ws();
        if (eof()) return true;
        if (peek() == '#') {
            while (!eof() && peek() != '\n') advance();
        }
        if (eof()) return true;
        if (peek() == '\r') advance();
        if (!eof() && peek() == '\n') {
            advance();
            return true;
        }
        return eof();
    }

    static bool is_bare_key_char(char c) {
        const unsigned char u = static_cast<unsigned char>(c);
        return (u >= 'a' && u <= 'z') ||
               (u >= 'A' && u <= 'Z') ||
               (u >= '0' && u <= '9') ||
               c == '_' || c == '-';
    }

    static void append_utf8(std::string& out, uint32_t cp) {
        if (cp <= 0x7Fu) {
            out.push_back(static_cast<char>(cp));
        } else if (cp <= 0x7FFu) {
            out.push_back(static_cast<char>(0xC0u | (cp >> 6)));
            out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
        } else if (cp <= 0xFFFFu) {
            out.push_back(static_cast<char>(0xE0u | (cp >> 12)));
            out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
            out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
        } else if (cp <= 0x10FFFFu) {
            out.push_back(static_cast<char>(0xF0u | (cp >> 18)));
            out.push_back(static_cast<char>(0x80u | ((cp >> 12) & 0x3Fu)));
            out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
            out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
        }
    }

    bool parse_hex_digits(size_t count, uint32_t& out) {
        if (pos_ + count > src_.size()) return false;
        uint32_t v = 0;
        for (size_t i = 0; i < count; ++i) {
            const char c = src_[pos_ + i];
            uint32_t d = 0;
            if (c >= '0' && c <= '9') d = static_cast<uint32_t>(c - '0');
            else if (c >= 'a' && c <= 'f') d = static_cast<uint32_t>(10 + c - 'a');
            else if (c >= 'A' && c <= 'F') d = static_cast<uint32_t>(10 + c - 'A');
            else return false;
            v = (v << 4) | d;
        }
        advance(count);
        out = v;
        return true;
    }

    bool parse_escape(std::string& out, bool multiline, std::string& err) {
        if (eof()) {
            err = make_error("unterminated escape sequence");
            return false;
        }
        const char esc = peek();
        advance();
        switch (esc) {
            case 'b':  out.push_back('\b'); return true;
            case 't':  out.push_back('\t'); return true;
            case 'n':  out.push_back('\n'); return true;
            case 'f':  out.push_back('\f'); return true;
            case 'r':  out.push_back('\r'); return true;
            case '"':  out.push_back('"');  return true;
            case '\\': out.push_back('\\'); return true;
            case 'u': {
                uint32_t cp = 0;
                if (!parse_hex_digits(4, cp)) {
                    err = make_error("invalid \\uXXXX escape");
                    return false;
                }
                append_utf8(out, cp);
                return true;
            }
            case 'U': {
                uint32_t cp = 0;
                if (!parse_hex_digits(8, cp) || cp > 0x10FFFFu) {
                    err = make_error("invalid \\UXXXXXXXX escape");
                    return false;
                }
                append_utf8(out, cp);
                return true;
            }
            case ' ':
            case '\t':
            case '\r':
            case '\n':
                if (multiline) {
                    bool saw_nl = (esc == '\n');
                    while (!eof()) {
                        const char c = peek();
                        if (c == ' ' || c == '\t' || c == '\r') {
                            advance();
                        } else if (c == '\n') {
                            saw_nl = true;
                            advance();
                        } else {
                            break;
                        }
                    }
                    if (!saw_nl) {
                        err = make_error("invalid whitespace escape in multiline string");
                        return false;
                    }
                    return true;
                }
                err = make_error("invalid escape sequence");
                return false;
            default:
                err = make_error(std::string("unsupported escape '\\") + esc + "'");
                return false;
        }
    }

    bool parse_basic_string(std::string& out, std::string& err) {
        out.clear();
        const bool is_multi = (pos_ + 2 < src_.size() && src_[pos_] == '"' && src_[pos_ + 1] == '"' && src_[pos_ + 2] == '"');
        if (is_multi) {
            advance(3);
            if (!eof() && peek() == '\r') advance();
            if (!eof() && peek() == '\n') advance();
            while (!eof()) {
                if (pos_ + 2 < src_.size() && src_[pos_] == '"' && src_[pos_ + 1] == '"' && src_[pos_ + 2] == '"') {
                    // Handle up to 2 extra quotes immediately before closing """.
                    size_t q = 0;
                    while (pos_ + q < src_.size() && src_[pos_ + q] == '"') ++q;
                    if (q <= 5) {
                        for (size_t i = 0; i < q - 3; ++i) out.push_back('"');
                        advance(q);
                        return true;
                    }
                    err = make_error("too many consecutive quotes in multiline string");
                    return false;
                }
                const char c = peek();
                if (c == '\\') {
                    advance();
                    if (!parse_escape(out, true, err)) return false;
                } else {
                    out.push_back(c);
                    advance();
                }
            }
            err = make_error("unterminated multiline basic string");
            return false;
        }

        advance(1); // opening "
        while (!eof()) {
            const char c = peek();
            if (c == '"') {
                advance();
                return true;
            }
            if (c == '\n' || c == '\r') {
                err = make_error("newline in single-line basic string");
                return false;
            }
            if (c == '\\') {
                advance();
                if (!parse_escape(out, false, err)) return false;
            } else {
                out.push_back(c);
                advance();
            }
        }
        err = make_error("unterminated basic string");
        return false;
    }

    bool parse_literal_string(std::string& out, std::string& err) {
        out.clear();
        const bool is_multi = (pos_ + 2 < src_.size() && src_[pos_] == '\'' && src_[pos_ + 1] == '\'' && src_[pos_ + 2] == '\'');
        if (is_multi) {
            advance(3);
            if (!eof() && peek() == '\r') advance();
            if (!eof() && peek() == '\n') advance();
            while (!eof()) {
                if (pos_ + 2 < src_.size() && src_[pos_] == '\'' && src_[pos_ + 1] == '\'' && src_[pos_ + 2] == '\'') {
                    size_t q = 0;
                    while (pos_ + q < src_.size() && src_[pos_ + q] == '\'') ++q;
                    if (q <= 5) {
                        for (size_t i = 0; i < q - 3; ++i) out.push_back('\'');
                        advance(q);
                        return true;
                    }
                    err = make_error("too many consecutive single quotes in multiline literal string");
                    return false;
                }
                out.push_back(peek());
                advance();
            }
            err = make_error("unterminated multiline literal string");
            return false;
        }

        advance(1); // opening '
        while (!eof()) {
            const char c = peek();
            if (c == '\'') {
                advance();
                return true;
            }
            if (c == '\n' || c == '\r') {
                err = make_error("newline in single-line literal string");
                return false;
            }
            out.push_back(c);
            advance();
        }
        err = make_error("unterminated literal string");
        return false;
    }

    bool parse_single_key(std::string& out) {
        if (eof()) return false;
        const char c = peek();
        std::string dummy_err;
        if (c == '"') {
            return parse_basic_string(out, dummy_err);
        }
        if (c == '\'') {
            return parse_literal_string(out, dummy_err);
        }
        const size_t start = pos_;
        while (!eof() && is_bare_key_char(peek())) {
            advance();
        }
        if (pos_ == start) return false;
        out.assign(src_.substr(start, pos_ - start));
        return true;
    }

    bool parse_key_path(std::vector<std::string>& out) {
        out.clear();
        while (true) {
            skip_inline_ws();
            std::string seg;
            if (!parse_single_key(seg)) return false;
            out.push_back(std::move(seg));
            skip_inline_ws();
            if (!eof() && peek() == '.') {
                advance();
                continue;
            }
            break;
        }
        return !out.empty();
    }

    bool parse_value(TomlValue& out, std::string& err) {
        if (eof()) {
            err = make_error("unexpected end of file while expecting value");
            return false;
        }
        const char c = peek();
        if (c == '"') {
            out.type = TomlValue::Type::String;
            return parse_basic_string(out.str_val, err);
        }
        if (c == '\'') {
            out.type = TomlValue::Type::String;
            return parse_literal_string(out.str_val, err);
        }
        if (c == '[') {
            return parse_array(out, err);
        }
        if (c == '{') {
            return parse_inline_table(out, err);
        }

        // Parse bare token (bool, int, float).
        const size_t start = pos_;
        while (!eof()) {
            const char ch = peek();
            if (ch == ' ' || ch == '\t' || ch == '\r' || ch == '\n' ||
                ch == '#' || ch == ',' || ch == ']' || ch == '}') {
                break;
            }
            advance();
        }
        const std::string token(src_.substr(start, pos_ - start));
        if (token.empty()) {
            err = make_error("empty value");
            return false;
        }
        if (token == "true") {
            out.type = TomlValue::Type::Bool;
            out.bool_val = true;
            return true;
        }
        if (token == "false") {
            out.type = TomlValue::Type::Bool;
            out.bool_val = false;
            return true;
        }

        // Remove TOML numeric underscores for parsing.
        std::string cleaned;
        cleaned.reserve(token.size());
        for (size_t i = 0; i < token.size(); ++i) {
            if (token[i] == '_') {
                if (i == 0 || i + 1 >= token.size() ||
                    !std::isdigit(static_cast<unsigned char>(token[i - 1])) ||
                    !std::isdigit(static_cast<unsigned char>(token[i + 1]))) {
                    err = make_error("invalid underscore in number: " + token);
                    return false;
                }
                continue;
            }
            cleaned.push_back(token[i]);
        }

        const bool is_float = (cleaned.find('.') != std::string::npos ||
                               cleaned.find('e') != std::string::npos ||
                               cleaned.find('E') != std::string::npos);
        if (is_float) {
            char* endp = nullptr;
            const double d = std::strtod(cleaned.c_str(), &endp);
            if (!endp || *endp != '\0' || !std::isfinite(d)) {
                err = make_error("invalid float value: " + token);
                return false;
            }
            out.type = TomlValue::Type::Double;
            out.dbl_val = d;
            return true;
        }

        char* endp = nullptr;
        const long long iv = std::strtoll(cleaned.c_str(), &endp, 10);
        if (!endp || *endp != '\0') {
            err = make_error("invalid scalar value: " + token);
            return false;
        }
        out.type = TomlValue::Type::Int;
        out.int_val = static_cast<int64_t>(iv);
        return true;
    }

    bool parse_array(TomlValue& out, std::string& err) {
        out = TomlValue::make_array();
        advance(); // [
        while (true) {
            skip_ws_and_comments(true);
            if (eof()) {
                err = make_error("unterminated array");
                return false;
            }
            if (peek() == ']') {
                advance();
                return true;
            }
            TomlValue elem;
            if (!parse_value(elem, err)) return false;
            out.array_val.push_back(std::move(elem));
            skip_ws_and_comments(true);
            if (eof()) {
                err = make_error("unterminated array");
                return false;
            }
            if (peek() == ',') {
                advance();
                continue;
            }
            if (peek() == ']') {
                advance();
                return true;
            }
            err = make_error("expected ',' or ']' in array");
            return false;
        }
    }

    bool parse_inline_table(TomlValue& out, std::string& err) {
        out = TomlValue::make_table();
        advance(); // {
        while (true) {
            skip_inline_ws();
            if (eof()) {
                err = make_error("unterminated inline table");
                return false;
            }
            if (peek() == '}') {
                advance();
                return true;
            }
            std::vector<std::string> kp;
            if (!parse_key_path(kp)) {
                err = make_error("invalid key in inline table");
                return false;
            }
            skip_inline_ws();
            if (eof() || peek() != '=') {
                err = make_error("expected '=' in inline table");
                return false;
            }
            advance();
            skip_inline_ws();
            TomlValue v;
            if (!parse_value(v, err)) return false;
            if (!assign_key_path(out, kp, std::move(v), err)) return false;
            skip_inline_ws();
            if (eof()) {
                err = make_error("unterminated inline table");
                return false;
            }
            if (peek() == ',') {
                advance();
                continue;
            }
            if (peek() == '}') {
                advance();
                return true;
            }
            err = make_error("expected ',' or '}' in inline table");
            return false;
        }
    }

    TomlValue* navigate_table_header(
        TomlValue& root,
        const std::vector<std::string>& path,
        bool is_array_table,
        std::string& err
    ) {
        TomlValue* cur = &root;
        for (size_t i = 0; i < path.size(); ++i) {
            const std::string& seg = path[i];
            const bool is_last = (i + 1 == path.size());
            if (cur->type != TomlValue::Type::Table) {
                err = make_error("cannot navigate non-table segment '" + seg + "'");
                return nullptr;
            }
            auto it = cur->table_val.find(seg);
            if (!is_last) {
                if (it == cur->table_val.end()) {
                    auto [ins, _] = cur->table_val.emplace(seg, TomlValue::make_table());
                    cur = &ins->second;
                } else if (it->second.type == TomlValue::Type::Table) {
                    cur = &it->second;
                } else if (it->second.type == TomlValue::Type::Array &&
                           !it->second.array_val.empty() &&
                           it->second.array_val.back().type == TomlValue::Type::Table) {
                    // Standard TOML semantics: [fixture.params] attaches to the latest [[fixture]] element.
                    cur = &it->second.array_val.back();
                } else {
                    err = make_error("table path conflict at '" + seg + "'");
                    return nullptr;
                }
            } else {
                if (is_array_table) {
                    if (it == cur->table_val.end()) {
                        auto [ins, _] = cur->table_val.emplace(seg, TomlValue::make_array());
                        it = ins;
                    } else if (it->second.type != TomlValue::Type::Array) {
                        err = make_error("cannot redefine non-array '" + seg + "' as array-of-tables");
                        return nullptr;
                    }
                    it->second.array_val.push_back(TomlValue::make_table());
                    return &it->second.array_val.back();
                } else {
                    if (it == cur->table_val.end()) {
                        auto [ins, _] = cur->table_val.emplace(seg, TomlValue::make_table());
                        return &ins->second;
                    }
                    if (it->second.type != TomlValue::Type::Table) {
                        err = make_error("cannot redefine non-table '" + seg + "' as table");
                        return nullptr;
                    }
                    return &it->second;
                }
            }
        }
        return cur;
    }

    bool assign_key_path(
        TomlValue& target_table,
        const std::vector<std::string>& path,
        TomlValue value,
        std::string& err
    ) {
        TomlValue* cur = &target_table;
        for (size_t i = 0; i + 1 < path.size(); ++i) {
            const std::string& seg = path[i];
            if (cur->type != TomlValue::Type::Table) {
                err = make_error("dotted key parent is not a table: " + seg);
                return false;
            }
            auto it = cur->table_val.find(seg);
            if (it == cur->table_val.end()) {
                auto [ins, _] = cur->table_val.emplace(seg, TomlValue::make_table());
                cur = &ins->second;
            } else if (it->second.type == TomlValue::Type::Table) {
                cur = &it->second;
            } else {
                err = make_error("dotted key conflict at '" + seg + "'");
                return false;
            }
        }
        cur->table_val[path.back()] = std::move(value);
        return true;
    }
};

// ============================================================================
// Validation & Audio Filter Chain Security Helpers
// ============================================================================

bool is_safe_param_id(const std::string& id) {
    if (id.empty() || id.size() > 64) return false;
    if (id == "intensity") return false;
    for (unsigned char ch : id) {
        const bool ok = (ch >= 'a' && ch <= 'z') ||
                        (ch >= 'A' && ch <= 'Z') ||
                        (ch >= '0' && ch <= '9') ||
                        ch == '_';
        if (!ok) return false;
    }
    return true;
}

bool is_safe_relative_filename(const std::string& name) {
    if (name.empty() || name.size() > 128) return false;
    if (name == "." || name == ".." || name.find("..") != std::string::npos) return false;
    for (unsigned char ch : name) {
        if (ch == '/' || ch == '\\' || ch == ':' || ch < 0x20) return false;
    }
    return true;
}

bool is_safe_ffmpeg_chain_char(char ch, bool allow_braces) {
    const unsigned char u = static_cast<unsigned char>(ch);
    if ((u >= 'a' && u <= 'z') || (u >= 'A' && u <= 'Z') || (u >= '0' && u <= '9')) return true;
    switch (ch) {
        case '_':
        case '-':
        case '.':
        case '+':
        case '=':
        case ':':
        case ',':
        case ';':
        case '/':
        case '[':
        case ']':
        case ' ':
            return true;
        case '{':
        case '}':
            return allow_braces;
        default:
            return false;
    }
}

std::string format_filter_number(double v) {
    if (!std::isfinite(v)) return "0";
    if (std::abs(v) < 1e-12) return "0";
    char buf[64]{};
    std::snprintf(buf, sizeof(buf), "%.6f", v);
    std::string s(buf);
    if (s.find('.') != std::string::npos) {
        while (!s.empty() && s.back() == '0') s.pop_back();
        if (!s.empty() && s.back() == '.') s.pop_back();
    }
    if (s == "-0" || s.empty()) return "0";
    return s;
}

bool validate_and_render_ffmpeg_chain(
    const std::string& tmpl,
    const std::vector<FxPackageParamSpec>& param_specs,
    const std::map<std::string, double>* param_values, // nullptr => validation only
    double intensity,
    std::string* out_rendered,
    std::string& out_error
) {
    if (tmpl.empty()) {
        out_error = "Audio package [ffmpeg].chain is empty";
        return false;
    }
    if (tmpl.size() > kMaxFfmpegChainBytes) {
        out_error = "Audio package [ffmpeg].chain exceeds 4096-byte limit";
        return false;
    }
    if (tmpl.find("..") != std::string::npos) {
        out_error = "Audio package [ffmpeg].chain contains forbidden '..' sequence";
        return false;
    }

    std::map<std::string, const FxPackageParamSpec*> spec_map;
    for (const auto& p : param_specs) {
        spec_map[p.id] = &p;
    }

    const double clamped_intensity = std::clamp(std::isfinite(intensity) ? intensity : 1.0, 0.0, 1.0);

    std::string rendered;
    if (out_rendered) rendered.reserve(tmpl.size() + 64);

    size_t i = 0;
    while (i < tmpl.size()) {
        const char ch = tmpl[i];
        if (!is_safe_ffmpeg_chain_char(ch, true)) {
            out_error = "Audio package [ffmpeg].chain contains forbidden character";
            return false;
        }

        if (ch == '}') {
            out_error = "Audio package [ffmpeg].chain contains unmatched '}'";
            return false;
        }

        if (ch == '{') {
            const bool is_double = (i + 1 < tmpl.size() && tmpl[i + 1] == '{');
            const size_t open_len = is_double ? 2u : 1u;
            if (is_double && i + 2 < tmpl.size() && tmpl[i + 2] == '{') {
                out_error = "Audio package [ffmpeg].chain contains invalid '{{{' placeholder";
                return false;
            }
            const size_t name_start = i + open_len;
            const size_t close_pos = is_double ? tmpl.find("}}", name_start) : tmpl.find('}', name_start);
            if (close_pos == std::string::npos) {
                out_error = "Audio package [ffmpeg].chain contains unterminated placeholder";
                return false;
            }
            const std::string token = tmpl.substr(name_start, close_pos - name_start);
            if (token.empty() || token.find('{') != std::string::npos || token.find('}') != std::string::npos) {
                out_error = "Audio package [ffmpeg].chain contains malformed placeholder";
                return false;
            }

            if (token == "intensity") {
                if (out_rendered) rendered += format_filter_number(clamped_intensity);
            } else {
                auto sit = spec_map.find(token);
                if (sit == spec_map.end()) {
                    out_error = "Audio package [ffmpeg].chain references undeclared placeholder '" + token + "'";
                    return false;
                }
                if (out_rendered) {
                    const FxPackageParamSpec& spec = *sit->second;
                    double v = spec.default_value;
                    if (param_values) {
                        auto vit = param_values->find(spec.id);
                        if (vit != param_values->end() && std::isfinite(vit->second)) {
                            v = vit->second;
                        }
                    }
                    v = std::clamp(v, spec.min_value, spec.max_value);
                    if (spec.type == "int") {
                        v = std::round(v);
                    } else if (spec.type == "bool") {
                        v = (v >= 0.5) ? 1.0 : 0.0;
                    }
                    rendered += format_filter_number(v);
                }
            }
            i = close_pos + open_len;
            continue;
        }

        if (out_rendered) rendered.push_back(ch);
        ++i;
    }

    if (out_rendered) {
        if (rendered.empty()) {
            out_error = "Rendered audio filter chain is empty";
            return false;
        }
        for (char c : rendered) {
            if (!is_safe_ffmpeg_chain_char(c, false)) {
                out_error = "Rendered audio filter chain contains unsafe character";
                return false;
            }
        }
        *out_rendered = std::move(rendered);
    }
    return true;
}

bool wgsl_has_entry_symbol(const std::string& src, const std::string& sym) {
    size_t pos = src.find(sym);
    while (pos != std::string::npos) {
        const bool left_ok = (pos == 0) ||
            !(std::isalnum(static_cast<unsigned char>(src[pos - 1])) || src[pos - 1] == '_');
        const size_t end = pos + sym.size();
        const bool right_ok = (end >= src.size()) ||
            !(std::isalnum(static_cast<unsigned char>(src[end])) || src[end] == '_');
        if (left_ok && right_ok) return true;
        pos = src.find(sym, pos + 1);
    }
    return false;
}

bool parse_fixtures_file(
    const fs::path& fixtures_path,
    std::vector<FxPackageFixtureSpec>& out_fixtures,
    std::string& out_error
) {
    out_fixtures.clear();
    std::error_code ec;
    if (!fs::exists(fixtures_path, ec) || ec) {
        return true; // fixtures.toml is optional
    }
    std::string text;
    if (!read_file_bounded(fixtures_path, kMaxTomlBytes, text, out_error)) {
        return false;
    }
    TomlValue root;
    TomlParser parser(text);
    if (!parser.parse(root, out_error)) {
        out_error = "fixtures.toml: " + out_error;
        return false;
    }

    const TomlValue* arr = root.find("fixture");
    if (!arr) arr = root.find("fixtures");
    if (!arr) return true;
    if (arr->type != TomlValue::Type::Array) {
        out_error = "fixtures.toml: [[fixture]] must be an array of tables";
        return false;
    }

    for (size_t idx = 0; idx < arr->array_val.size(); ++idx) {
        const auto& item = arr->array_val[idx];
        if (item.type != TomlValue::Type::Table) {
            out_error = "fixtures.toml: fixture entry #" + std::to_string(idx) + " is not a table";
            return false;
        }
        FxPackageFixtureSpec fx;
        if (const auto* n = item.find("name")) {
            n->as_string(fx.name);
        }
        if (fx.name.empty()) {
            fx.name = "fixture_" + std::to_string(idx);
        }
        if (const auto* t = item.find("time_sec")) {
            t->as_double(fx.time_sec);
        } else if (const auto* t2 = item.find("time")) {
            t2->as_double(fx.time_sec);
        }
        if (!std::isfinite(fx.time_sec)) fx.time_sec = 0.0;

        if (const auto* inten = item.find("intensity")) {
            inten->as_double(fx.intensity);
        }
        if (!std::isfinite(fx.intensity)) fx.intensity = 1.0;
        fx.intensity = std::clamp(fx.intensity, 0.0, 1.0);

        if (const auto* nz = item.find("expect_nonzero_diff")) {
            nz->as_bool(fx.expect_nonzero_diff);
        }

        if (const auto* md = item.find("min_luma_diff")) {
            md->as_double(fx.min_luma_diff);
        } else if (const auto* mr = item.find("min_rms_diff")) {
            mr->as_double(fx.min_luma_diff);
        }
        if (!std::isfinite(fx.min_luma_diff) || fx.min_luma_diff < 0.0) {
            fx.min_luma_diff = 0.001;
        }

        if (const auto* prog = item.find("progress")) {
            double pv = 0.5;
            if (prog->as_double(pv) && std::isfinite(pv)) {
                fx.progress = std::clamp(pv, 0.0, 1.0);
                fx.has_progress = true;
            }
        }
        if (const auto* ia = item.find("expect_identity_a")) {
            ia->as_bool(fx.expect_identity_a);
        }
        if (const auto* ib = item.find("expect_identity_b")) {
            ib->as_bool(fx.expect_identity_b);
        }
        if (const auto* mda = item.find("max_diff_a")) {
            double v = -1.0;
            if (mda->as_double(v) && std::isfinite(v) && v >= 0.0) {
                fx.max_diff_a = v;
            }
        }
        if (const auto* mdb = item.find("max_diff_b")) {
            double v = -1.0;
            if (mdb->as_double(v) && std::isfinite(v) && v >= 0.0) {
                fx.max_diff_b = v;
            }
        }
        if (const auto* mna = item.find("min_diff_a")) {
            double v = -1.0;
            if (mna->as_double(v) && std::isfinite(v) && v >= 0.0) {
                fx.min_diff_a = v;
            }
        }
        if (const auto* mnb = item.find("min_diff_b")) {
            double v = -1.0;
            if (mnb->as_double(v) && std::isfinite(v) && v >= 0.0) {
                fx.min_diff_b = v;
            }
        }

        if (const auto* pt = item.find("params"); pt && pt->type == TomlValue::Type::Table) {
            for (const auto& [pk, pv] : pt->table_val) {
                double num = 0.0;
                if (pv.as_double(num) && std::isfinite(num)) {
                    fx.params[pk] = num;
                }
            }
        }
        out_fixtures.push_back(std::move(fx));
    }
    return true;
}

std::vector<fs::path> collect_default_search_roots(const std::vector<std::string>& extra_dirs) {
    std::vector<fs::path> roots;
    std::set<std::string> seen;

    auto add_dir = [&](const fs::path& p, bool require_exists) {
        if (p.empty()) return;
        std::error_code ec;
        if (require_exists && (!fs::exists(p, ec) || !fs::is_directory(p, ec) || ec)) {
            return;
        }
        const std::string key = canonical_dir_key(p);
        if (seen.insert(key).second) {
            roots.push_back(p);
        }
    };

    auto walk_ancestors = [&](const fs::path& start, int max_depth) {
        if (start.empty()) return;
        fs::path cur = start;
        for (int depth = 0; depth <= max_depth; ++depth) {
            add_dir(cur / "resources" / "fx-packages", true);
            add_dir(cur / "fx-packages", true);
            if (!cur.has_parent_path() || cur.parent_path() == cur) break;
            cur = cur.parent_path();
        }
    };

    // 1. Walk up to 6 parent levels from the current binary/DLL/addon module directory
    //    (covers directcut_core.node under native/build-addon/Release/ and packaged Electron resources).
    walk_ancestors(get_current_module_dir(), 6);

    // 2. Walk up to 8 parent levels from the host executable directory
    //    (covers pnpm nested electron.exe at depth 6 as well as directcut-cli.exe).
    walk_ancestors(get_executable_dir(), 8);

    // 3. Walk up to 5 parent levels from current working directory (covers apps/desktop at depth 2+).
    {
        std::error_code ec;
        const fs::path cwd = fs::current_path(ec);
        if (!ec && !cwd.empty()) {
            walk_ancestors(cwd, 5);
        }
    }

    // 4. User-level %APPDATA%/DirectCut/fx-packages (or ~/.config/DirectCut/fx-packages on POSIX).
#ifdef _WIN32
    if (const std::string appdata = get_env_var("APPDATA"); !appdata.empty()) {
        add_dir(utf8_to_path(appdata) / "DirectCut" / "fx-packages", true);
    }
#else
    if (const std::string home = get_env_var("HOME"); !home.empty()) {
        add_dir(utf8_to_path(home) / ".config" / "DirectCut" / "fx-packages", true);
    }
#endif

    // 4. Environment override DIRECTCUT_FX_PACKAGES_DIR (supports ';' separated directories; ':' on POSIX).
    if (const std::string env_dirs = get_env_var("DIRECTCUT_FX_PACKAGES_DIR"); !env_dirs.empty()) {
        size_t start = 0;
        while (start <= env_dirs.size()) {
            size_t end = env_dirs.find(';', start);
#ifndef _WIN32
            const size_t colon = env_dirs.find(':', start);
            if (colon != std::string::npos && (end == std::string::npos || colon < end)) {
                end = colon;
            }
#endif
            const size_t len = (end == std::string::npos) ? (env_dirs.size() - start) : (end - start);
            std::string item = env_dirs.substr(start, len);
            while (!item.empty() && std::isspace(static_cast<unsigned char>(item.front()))) item.erase(item.begin());
            while (!item.empty() && std::isspace(static_cast<unsigned char>(item.back()))) item.pop_back();
            if (!item.empty()) {
                add_dir(utf8_to_path(item), true);
            }
            if (end == std::string::npos) break;
            start = end + 1;
        }
    }

    // 5. Caller-supplied extra directories.
    for (const auto& d : extra_dirs) {
        if (!d.empty()) {
            add_dir(utf8_to_path(d), true);
        }
    }

    return roots;
}

std::string find_default_shader_dir() {
    auto check_dir = [](const fs::path& dir) -> bool {
        std::error_code ec;
        return fs::exists(dir / "composite_layer.wgsl", ec) && !ec;
    };

    auto search_ancestors = [&](const fs::path& start, int max_depth) -> std::string {
        if (start.empty()) return {};
        fs::path cur = start;
        for (int depth = 0; depth <= max_depth; ++depth) {
            if (check_dir(cur / "shaders")) return path_to_utf8(cur / "shaders");
            if (check_dir(cur / "native" / "gpu" / "shaders")) return path_to_utf8(cur / "native" / "gpu" / "shaders");
            if (check_dir(cur / "resources" / "shaders")) return path_to_utf8(cur / "resources" / "shaders");
            if (!cur.has_parent_path() || cur.parent_path() == cur) break;
            cur = cur.parent_path();
        }
        return {};
    };

    if (std::string found = search_ancestors(get_current_module_dir(), 6); !found.empty()) {
        return found;
    }
    if (std::string found = search_ancestors(get_executable_dir(), 8); !found.empty()) {
        return found;
    }
    std::error_code ec;
    const fs::path cwd = fs::current_path(ec);
    if (!ec && !cwd.empty()) {
        if (std::string found = search_ancestors(cwd, 5); !found.empty()) {
            return found;
        }
    }
    return {};
}

/// Deterministic 128x128 high-contrast RGBA8 synthetic golden test pattern with dark backdrop,
/// bright highlight blocks, sharp monochrome checkerboards, saturated color bars, and smooth gradients
/// to exercise bloom, halation, Sobel ink edges, radial dispersion, CRT scanlines, and VHS tracking.
std::vector<uint8_t> make_golden_test_image_128x128() {
    constexpr uint32_t kW = 128;
    constexpr uint32_t kH = 128;
    std::vector<uint8_t> rgba(static_cast<size_t>(kW) * kH * 4, 255);

    auto set_px = [&](uint32_t x, uint32_t y, uint8_t r, uint8_t g, uint8_t b) {
        const size_t o = (static_cast<size_t>(y) * kW + x) * 4;
        rgba[o] = r;
        rgba[o + 1] = g;
        rgba[o + 2] = b;
        rgba[o + 3] = 255;
    };

    for (uint32_t y = 0; y < kH; ++y) {
        for (uint32_t x = 0; x < kW; ++x) {
            // Base dark navy gradient (provides strong bloom/halation contrast)
            uint8_t r = static_cast<uint8_t>(16u + (x * 26u) / kW);
            uint8_t g = static_cast<uint8_t>(20u + (y * 28u) / kH);
            uint8_t b = static_cast<uint8_t>(32u + ((x + y) * 38u) / (kW + kH));

            // Top-left quadrant: sharp 4x4 high-contrast B&W checkerboard (outer radial dispersion & Sobel edges)
            if (x < 56 && y < 56) {
                const bool bright = (((x / 4u) + (y / 4u)) % 2u) == 0u;
                if (bright) { r = 252; g = 248; b = 242; }
                else        { r = 12;  g = 14;  b = 18;  }
            }
            // Top-right quadrant: smooth colorful gradient + bright diagonal highlight stripe
            else if (x >= 68 && y < 56) {
                const uint32_t lx = x - 68;
                r = static_cast<uint8_t>(30u + (lx * 220u) / 60u);
                g = static_cast<uint8_t>(25u + (y * 210u) / 56u);
                b = static_cast<uint8_t>(230u - (lx * 180u) / 60u);
                const int diag_dist = std::abs(static_cast<int>(lx) - static_cast<int>(y));
                if (diag_dist <= 4) {
                    r = 255; g = 252; b = 245;
                }
            }
            // Bottom-left quadrant: saturated vertical color bars separated by dark gaps (VHS chroma bleed & CRT triad)
            else if (x < 64 && y >= 68) {
                const uint32_t bar = (x / 8u) % 8u;
                if (x % 8u == 0u) {
                    r = 14; g = 14; b = 18;
                } else {
                    static constexpr uint8_t kBars[8][3] = {
                        {255, 40,  40 },
                        {255, 220, 30 },
                        {30,  245, 70 },
                        {30,  235, 255},
                        {45,  80,  255},
                        {255, 45,  220},
                        {255, 255, 255},
                        {24,  28,  36 }
                    };
                    r = kBars[bar][0];
                    g = kBars[bar][1];
                    b = kBars[bar][2];
                }
            }
            // Bottom-right quadrant: dark backdrop with bright glowing highlight squares & concentric frame
            else if (x >= 68 && y >= 68) {
                r = 16; g = 18; b = 26;
                const bool center_bright = (x >= 84 && x < 112 && y >= 84 && y < 112);
                const bool ring = ((x == 74 || x == 121) && y >= 74 && y <= 121) ||
                                  ((y == 74 || y == 121) && x >= 74 && x <= 121);
                if (center_bright) {
                    r = 255; g = 246; b = 232;
                } else if (ring) {
                    r = 255; g = 90; b = 60;
                }
            }

            // Center bright specular cross-bar across dark gutter for halation/bloom bleed
            if ((x >= 58 && x <= 65 && y >= 24 && y <= 104) ||
                (y >= 58 && y <= 65 && x >= 24 && x <= 104)) {
                r = 255; g = 250; b = 240;
            }

            set_px(x, y, r, g, b);
        }
    }
    return rgba;
}

/// Deterministic 128x128 RGBA8 warm-red checkerboard pattern (Frame A for dual-texture transition fixtures).
std::vector<uint8_t> make_transition_test_image_a_128x128() {
    constexpr uint32_t kW = 128;
    constexpr uint32_t kH = 128;
    std::vector<uint8_t> rgba(static_cast<size_t>(kW) * kH * 4, 255);
    for (uint32_t y = 0; y < kH; ++y) {
        for (uint32_t x = 0; x < kW; ++x) {
            const bool cell = (((x / 8u) + (y / 8u)) % 2u) == 0u;
            const uint32_t grad_x = (x * 24u) / kW;
            const uint32_t grad_y = (y * 20u) / kH;
            uint8_t r = 0, g = 0, b = 0;
            if (cell) {
                r = static_cast<uint8_t>(std::min<uint32_t>(255u, 224u + grad_x));
                g = static_cast<uint8_t>(42u + grad_y);
                b = static_cast<uint8_t>(22u + (grad_x / 2u));
            } else {
                r = static_cast<uint8_t>(std::min<uint32_t>(255u, 232u + (grad_y / 2u)));
                g = static_cast<uint8_t>(142u + grad_x);
                b = static_cast<uint8_t>(36u + grad_y);
            }
            const size_t o = (static_cast<size_t>(y) * kW + x) * 4;
            rgba[o]     = r;
            rgba[o + 1] = g;
            rgba[o + 2] = b;
            rgba[o + 3] = 255;
        }
    }
    return rgba;
}

/// Deterministic 128x128 RGBA8 cool-blue color bars pattern (Frame B for dual-texture transition fixtures).
std::vector<uint8_t> make_transition_test_image_b_128x128() {
    constexpr uint32_t kW = 128;
    constexpr uint32_t kH = 128;
    static constexpr uint8_t kCoolBars[8][3] = {
        {18,  72,  238},
        {20,  176, 245},
        {42,  48,  196},
        {92,  212, 250},
        {16,  124, 222},
        {58,  84,  236},
        {26,  196, 214},
        {24,  58,  164}
    };
    std::vector<uint8_t> rgba(static_cast<size_t>(kW) * kH * 4, 255);
    for (uint32_t y = 0; y < kH; ++y) {
        const int y_mod = static_cast<int>((y * 24u) / kH) - 12;
        for (uint32_t x = 0; x < kW; ++x) {
            const uint32_t bar = (x / 16u) % 8u;
            const int r = std::clamp(static_cast<int>(kCoolBars[bar][0]) + y_mod / 2, 0, 255);
            const int g = std::clamp(static_cast<int>(kCoolBars[bar][1]) + y_mod, 0, 255);
            const int b = std::clamp(static_cast<int>(kCoolBars[bar][2]) + y_mod / 2, 0, 255);
            const size_t o = (static_cast<size_t>(y) * kW + x) * 4;
            rgba[o]     = static_cast<uint8_t>(r);
            rgba[o + 1] = static_cast<uint8_t>(g);
            rgba[o + 2] = static_cast<uint8_t>(b);
            rgba[o + 3] = 255;
        }
    }
    return rgba;
}

} // namespace

struct FxPackageRegistry::Impl {
    mutable std::mutex mu;
    bool initialized = false;
    std::atomic<uint64_t> generation{0};
    std::vector<std::string> search_dirs;
    std::map<std::string, FxPackageManifest> packages;
    std::vector<FxPackageManifest> invalid_packages;

    void ensure_initialized_locked(const FxPackageRegistry& self) {
        if (initialized) return;
        discover_locked(self, {});
    }

    size_t discover_locked(const FxPackageRegistry& self, const std::vector<std::string>& extra_dirs) {
        const auto roots = collect_default_search_roots(extra_dirs);
        std::vector<std::string> dirs_utf8;
        dirs_utf8.reserve(roots.size());
        for (const auto& r : roots) {
            dirs_utf8.push_back(path_to_utf8(r));
        }

        std::map<std::string, FxPackageManifest> loaded;
        std::vector<FxPackageManifest> invalid;

        for (const auto& root : roots) {
            std::error_code ec;
            if (!fs::exists(root, ec) || !fs::is_directory(root, ec) || ec) continue;

            // Support pointing DIRECTCUT_FX_PACKAGES_DIR / extra_dirs directly at a single package directory.
            if (fs::exists(root / "effect.toml", ec) && !ec) {
                FxPackageManifest m;
                std::string err;
                if (self.validate_package_dir(path_to_utf8(root), m, &err)) {
                    loaded[m.id] = std::move(m);
                } else {
                    invalid.push_back(std::move(m));
                }
                continue;
            }

            std::vector<fs::path> subdirs;
            for (const auto& entry : fs::directory_iterator(root, ec)) {
                if (ec) break;
                std::error_code sec;
                if (!entry.is_directory(sec) || sec) continue;
                const std::string fname = path_to_utf8(entry.path().filename());
                if (fname.empty() || fname.front() == '.') continue;
                subdirs.push_back(entry.path());
            }
            std::sort(subdirs.begin(), subdirs.end(), [](const fs::path& a, const fs::path& b) {
                return path_to_utf8(a.filename()) < path_to_utf8(b.filename());
            });

            for (const auto& subdir : subdirs) {
                FxPackageManifest m;
                std::string err;
                if (self.validate_package_dir(path_to_utf8(subdir), m, &err)) {
                    loaded[m.id] = std::move(m);
                } else {
                    invalid.push_back(std::move(m));
                }
            }
        }

        search_dirs = std::move(dirs_utf8);
        packages = std::move(loaded);
        invalid_packages = std::move(invalid);
        initialized = true;
        generation.fetch_add(1, std::memory_order_acq_rel);
        return packages.size();
    }
};

FxPackageRegistry::FxPackageRegistry() : impl_(new Impl()) {}
FxPackageRegistry::~FxPackageRegistry() {
    delete impl_;
    impl_ = nullptr;
}

FxPackageRegistry& FxPackageRegistry::instance() {
    static FxPackageRegistry s_instance;
    return s_instance;
}

size_t FxPackageRegistry::discover_and_reload(const std::vector<std::string>& extra_dirs) {
    std::lock_guard<std::mutex> lk(impl_->mu);
    return impl_->discover_locked(*this, extra_dirs);
}

std::vector<FxPackageManifest> FxPackageRegistry::list_packages() {
    std::lock_guard<std::mutex> lk(impl_->mu);
    impl_->ensure_initialized_locked(*this);
    std::vector<FxPackageManifest> out;
    out.reserve(impl_->packages.size());
    for (const auto& [_, m] : impl_->packages) {
        out.push_back(m);
    }
    return out;
}

std::vector<FxPackageManifest> FxPackageRegistry::list_invalid_packages() {
    std::lock_guard<std::mutex> lk(impl_->mu);
    impl_->ensure_initialized_locked(*this);
    return impl_->invalid_packages;
}

std::optional<FxPackageManifest> FxPackageRegistry::find_package(const std::string& id_or_kind) {
    const std::string id = strip_pkg_prefix(id_or_kind);
    if (id.empty()) return std::nullopt;
    std::lock_guard<std::mutex> lk(impl_->mu);
    impl_->ensure_initialized_locked(*this);
    auto it = impl_->packages.find(id);
    if (it == impl_->packages.end()) return std::nullopt;
    return it->second;
}

bool FxPackageRegistry::validate_package_dir(
    const std::string& dir_path,
    FxPackageManifest& out_manifest,
    std::string* out_error
) const {
    out_manifest = FxPackageManifest{};
    out_manifest.package_dir = dir_path;
    out_manifest.valid = false;

    auto fail = [&](const std::string& msg) -> bool {
        out_manifest.valid = false;
        out_manifest.validation_error = msg;
        if (out_error) *out_error = msg;
        return false;
    };

    const fs::path dir = utf8_to_path(dir_path);
    std::error_code ec;
    if (!fs::exists(dir, ec) || !fs::is_directory(dir, ec) || ec) {
        return fail("Package directory does not exist: " + dir_path);
    }

    const fs::path manifest_path = dir / "effect.toml";
    std::string toml_text;
    std::string io_err;
    if (!read_file_bounded(manifest_path, kMaxTomlBytes, toml_text, io_err)) {
        return fail(io_err);
    }

    TomlValue root;
    TomlParser parser(toml_text);
    std::string parse_err;
    if (!parser.parse(root, parse_err)) {
        return fail("effect.toml: " + parse_err);
    }

    const TomlValue* effect_tbl = root.find("effect");
    if (!effect_tbl || effect_tbl->type != TomlValue::Type::Table) {
        effect_tbl = root.find("package");
    }
    if (!effect_tbl || effect_tbl->type != TomlValue::Type::Table) {
        effect_tbl = &root;
    }

    auto read_str = [&](const char* key, std::string& dst) {
        if (const auto* v = effect_tbl->find(key)) {
            v->as_string(dst);
        } else if (effect_tbl != &root) {
            if (const auto* rv = root.find(key)) rv->as_string(dst);
        }
    };

    read_str("id", out_manifest.id);
    read_str("name", out_manifest.name);
    read_str("version", out_manifest.version);
    read_str("author", out_manifest.author);
    read_str("license", out_manifest.license);
    read_str("category", out_manifest.category);
    read_str("kind", out_manifest.kind);
    read_str("description", out_manifest.description);

    int64_t fmt_val = 0;
    if (const auto* fv = root.find("format"); fv && fv->as_int(fmt_val)) {
        out_manifest.format = static_cast<int>(fmt_val);
    } else if (const auto* efv = effect_tbl->find("format"); efv && efv->as_int(fmt_val)) {
        out_manifest.format = static_cast<int>(fmt_val);
    } else {
        out_manifest.format = (out_manifest.kind == "audio") ? 1 : 2;
    }

    if (!ClipFxItem::is_valid_package_token(out_manifest.id)) {
        return fail("Invalid package id '" + out_manifest.id + "' (must satisfy ClipFxItem::is_valid_package_token)");
    }
    if (out_manifest.name.empty()) {
        return fail("Package '" + out_manifest.id + "' is missing required 'name'");
    }
    if (out_manifest.kind != "video" && out_manifest.kind != "audio" && out_manifest.kind != "transition") {
        return fail("Package '" + out_manifest.id + "' has unsupported kind '" + out_manifest.kind + "' (expected 'video', 'audio', or 'transition')");
    }
    if (out_manifest.format < 1 || out_manifest.format > 2) {
        return fail("Package '" + out_manifest.id + "' has unsupported format version " + std::to_string(out_manifest.format));
    }

    // Parse & validate [[param]] declarations.
    const TomlValue* params_arr = root.find("param");
    if (!params_arr) params_arr = root.find("params");
    if (params_arr) {
        if (params_arr->type != TomlValue::Type::Array) {
            return fail("Package '" + out_manifest.id + "': [[param]] must be an array of tables");
        }
        std::set<std::string> seen_param_ids;
        std::set<int> seen_slots;
        for (size_t pi = 0; pi < params_arr->array_val.size(); ++pi) {
            const auto& pt = params_arr->array_val[pi];
            if (pt.type != TomlValue::Type::Table) {
                return fail("Package '" + out_manifest.id + "': [[param]] entry #" + std::to_string(pi) + " is not a table");
            }
            FxPackageParamSpec ps;
            if (const auto* k = pt.find("key")) k->as_string(ps.id);
            else if (const auto* idv = pt.find("id")) idv->as_string(ps.id);

            if (!is_safe_param_id(ps.id)) {
                return fail("Package '" + out_manifest.id + "': invalid param key '" + ps.id + "'");
            }
            if (!seen_param_ids.insert(ps.id).second) {
                return fail("Package '" + out_manifest.id + "': duplicate param key '" + ps.id + "'");
            }

            if (const auto* lb = pt.find("label")) lb->as_string(ps.label);
            if (ps.label.empty()) ps.label = ps.id;

            if (const auto* ty = pt.find("type")) ty->as_string(ps.type);
            if (ps.type != "float" && ps.type != "int" && ps.type != "bool") {
                return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has invalid type '" + ps.type + "'");
            }

            if (const auto* mn = pt.find("min")) {
                if (!mn->as_double(ps.min_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric min");
            } else if (const auto* mn2 = pt.find("min_value")) {
                if (!mn2->as_double(ps.min_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric min_value");
            }

            if (const auto* mx = pt.find("max")) {
                if (!mx->as_double(ps.max_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric max");
            } else if (const auto* mx2 = pt.find("max_value")) {
                if (!mx2->as_double(ps.max_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric max_value");
            }

            if (const auto* dv = pt.find("default")) {
                if (!dv->as_double(ps.default_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric default");
            } else if (const auto* dv2 = pt.find("default_value")) {
                if (!dv2->as_double(ps.default_value)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric default_value");
            } else {
                ps.default_value = ps.min_value;
            }

            if (const auto* st = pt.find("step")) {
                if (!st->as_double(ps.step)) return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-numeric step");
            }

            if (const auto* sl = pt.find("slot")) {
                int64_t slot64 = -1;
                if (!sl->as_int(slot64)) {
                    return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' slot must be an integer");
                }
                ps.slot = static_cast<int>(slot64);
            }

            if (!std::isfinite(ps.min_value) || !std::isfinite(ps.max_value) ||
                !std::isfinite(ps.default_value) || !std::isfinite(ps.step)) {
                return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has non-finite bounds");
            }
            if (ps.min_value > ps.max_value) {
                return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has min > max");
            }
            if (ps.default_value < ps.min_value - 1e-12 || ps.default_value > ps.max_value + 1e-12) {
                return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' default is outside [min, max]");
            }
            if (ps.step < 0.0) {
                return fail("Package '" + out_manifest.id + "': param '" + ps.id + "' has negative step");
            }

            if (out_manifest.kind == "video" || out_manifest.kind == "transition") {
                if (ps.slot < 0 || ps.slot > 15) {
                    return fail("Package '" + out_manifest.id + "': " + out_manifest.kind + " param '" + ps.id + "' slot must be in [0, 15]");
                }
                if (!seen_slots.insert(ps.slot).second) {
                    return fail("Package '" + out_manifest.id + "': duplicate WGSL uniform slot " + std::to_string(ps.slot));
                }
            } else if (ps.slot >= 0) {
                if (ps.slot > 15 || !seen_slots.insert(ps.slot).second) {
                    return fail("Package '" + out_manifest.id + "': invalid or duplicate slot " + std::to_string(ps.slot));
                }
            }

            out_manifest.params.push_back(std::move(ps));
        }
    }

    if (out_manifest.kind == "video" || out_manifest.kind == "transition") {
        std::string wgsl_file = "effect.wgsl";
        std::string vert_entry = "vs_main";
        std::string frag_entry = "fs_main";
        if (const auto* wt = root.find("wgsl"); wt && wt->type == TomlValue::Type::Table) {
            if (const auto* f = wt->find("file")) f->as_string(wgsl_file);
            if (const auto* ve = wt->find("vertex_entry")) ve->as_string(vert_entry);
            if (const auto* fe = wt->find("entry")) fe->as_string(frag_entry);
        }
        if (!is_safe_relative_filename(wgsl_file)) {
            return fail("Package '" + out_manifest.id + "': unsafe [wgsl].file path '" + wgsl_file + "'");
        }
        if (vert_entry != "vs_main" || frag_entry != "fs_main") {
            return fail("Package '" + out_manifest.id + "': [wgsl] entries must be vs_main / fs_main");
        }

        const fs::path wgsl_abs = dir / utf8_to_path(wgsl_file);
        std::string wgsl_src;
        std::string wgsl_err;
        if (!read_file_bounded(wgsl_abs, kMaxWgslBytes, wgsl_src, wgsl_err)) {
            return fail("Package '" + out_manifest.id + "': " + wgsl_err);
        }
        if (wgsl_src.find('\0') != std::string::npos) {
            return fail("Package '" + out_manifest.id + "': WGSL source contains NUL byte");
        }
        if (!wgsl_has_entry_symbol(wgsl_src, "vs_main") || !wgsl_has_entry_symbol(wgsl_src, "fs_main")) {
            return fail("Package '" + out_manifest.id + "': effect.wgsl must define both vs_main and fs_main");
        }
        if (out_manifest.kind == "transition") {
            if (!wgsl_has_entry_symbol(wgsl_src, "tex_a") || !wgsl_has_entry_symbol(wgsl_src, "tex_b")) {
                return fail("Package '" + out_manifest.id + "': transition effect.wgsl must declare both tex_a and tex_b");
            }
        }
        out_manifest.wgsl_path = path_to_utf8(wgsl_abs);
        out_manifest.wgsl_source = std::move(wgsl_src);
    } else {
        const TomlValue* ff = root.find("ffmpeg");
        if (!ff || ff->type != TomlValue::Type::Table) {
            return fail("Audio package '" + out_manifest.id + "' is missing [ffmpeg] section");
        }
        const TomlValue* chain_v = ff->find("chain");
        if (!chain_v || !chain_v->as_string(out_manifest.ffmpeg_chain_template)) {
            return fail("Audio package '" + out_manifest.id + "' is missing [ffmpeg].chain string");
        }
        std::string chain_err;
        if (!validate_and_render_ffmpeg_chain(
                out_manifest.ffmpeg_chain_template,
                out_manifest.params,
                nullptr,
                1.0,
                nullptr,
                chain_err)) {
            return fail("Audio package '" + out_manifest.id + "': " + chain_err);
        }
    }

    std::string fx_err;
    if (!parse_fixtures_file(dir / "fixtures.toml", out_manifest.fixtures, fx_err)) {
        return fail("Package '" + out_manifest.id + "': " + fx_err);
    }

    out_manifest.valid = true;
    out_manifest.validation_error.clear();
    if (out_error) out_error->clear();
    return true;
}

bool FxPackageRegistry::render_audio_filter_chain(
    const std::string& pkg_id,
    const std::map<std::string, double>& params,
    double intensity,
    std::string& out_chain,
    std::string* out_error
) {
    out_chain.clear();
    const auto pkg = find_package(pkg_id);
    if (!pkg.has_value() || !pkg->valid) {
        if (out_error) *out_error = "FX package not found: " + pkg_id;
        return false;
    }
    if (pkg->kind != "audio") {
        if (out_error) *out_error = "FX package '" + pkg->id + "' is not an audio package (kind=" + pkg->kind + ")";
        return false;
    }
    std::string err;
    if (!validate_and_render_ffmpeg_chain(
            pkg->ffmpeg_chain_template,
            pkg->params,
            &params,
            intensity,
            &out_chain,
            err)) {
        if (out_error) *out_error = err;
        out_chain.clear();
        return false;
    }
    if (out_error) out_error->clear();
    return true;
}

std::vector<std::string> FxPackageRegistry::search_dirs() const {
    std::lock_guard<std::mutex> lk(impl_->mu);
    if (!impl_->initialized) {
        const auto roots = collect_default_search_roots({});
        std::vector<std::string> out;
        out.reserve(roots.size());
        for (const auto& r : roots) {
            out.push_back(path_to_utf8(r));
        }
        return out;
    }
    return impl_->search_dirs;
}

uint64_t FxPackageRegistry::generation() const {
    return impl_->generation.load(std::memory_order_acquire);
}

std::vector<FxPackageFixtureRunReport> run_fx_package_fixtures(
    const std::string& pkg_id,
    WgpuCompositor* compositor
) {
    auto& reg = FxPackageRegistry::instance();
    std::vector<FxPackageManifest> targets;

    if (!pkg_id.empty()) {
        auto found = reg.find_package(pkg_id);
        if (!found.has_value()) {
            FxPackageFixtureRunReport rep;
            rep.package_id = strip_pkg_prefix(pkg_id);
            rep.ok = false;
            rep.error = "FX package not found: " + pkg_id;
            return {rep};
        }
        targets.push_back(std::move(*found));
    } else {
        targets = reg.list_packages();
    }

    bool needs_video_gpu = false;
    bool needs_trans_gpu = false;
    for (const auto& m : targets) {
        if (m.kind == "video") needs_video_gpu = true;
        else if (m.kind == "transition") needs_trans_gpu = true;
    }
    const bool needs_gpu = needs_video_gpu || needs_trans_gpu;

    std::unique_ptr<WgpuCompositor> owned_comp;
    WgpuCompositor* active_comp = compositor;
    if (needs_gpu && !active_comp) {
        owned_comp = std::make_unique<WgpuCompositor>();
        const std::string shader_dir = find_default_shader_dir();
        if (!shader_dir.empty()) {
            (void)owned_comp->initialize(shader_dir);
        }
        active_comp = owned_comp.get();
    }

    std::vector<uint8_t> golden_img;
    if (needs_video_gpu) {
        golden_img = make_golden_test_image_128x128();
    }
    std::vector<uint8_t> trans_img_a;
    std::vector<uint8_t> trans_img_b;
    if (needs_trans_gpu) {
        trans_img_a = make_transition_test_image_a_128x128();
        trans_img_b = make_transition_test_image_b_128x128();
    }

    std::vector<FxPackageFixtureRunReport> reports;
    reports.reserve(targets.size());

    for (const auto& m : targets) {
        FxPackageFixtureRunReport rep;
        rep.package_id = m.id;
        rep.kind = m.kind;

        std::vector<FxPackageFixtureSpec> cases = m.fixtures;
        if (cases.empty()) {
            if (m.kind == "transition") {
                std::map<std::string, double> def_params;
                for (const auto& p : m.params) {
                    def_params[p.id] = p.default_value;
                }
                FxPackageFixtureSpec c0;
                c0.name = "start_edge";
                c0.progress = 0.0;
                c0.has_progress = true;
                c0.time_sec = 0.0;
                c0.expect_identity_a = true;
                c0.expect_nonzero_diff = false;
                c0.min_luma_diff = 0.0;
                c0.params = def_params;

                FxPackageFixtureSpec c1;
                c1.name = "midpoint";
                c1.progress = 0.5;
                c1.has_progress = true;
                c1.time_sec = 0.5;
                c1.expect_nonzero_diff = true;
                c1.min_luma_diff = 0.02;
                c1.params = def_params;

                FxPackageFixtureSpec c2;
                c2.name = "end_edge";
                c2.progress = 1.0;
                c2.has_progress = true;
                c2.time_sec = 1.0;
                c2.expect_identity_b = true;
                c2.expect_nonzero_diff = false;
                c2.min_luma_diff = 0.0;
                c2.params = std::move(def_params);

                cases.push_back(std::move(c0));
                cases.push_back(std::move(c1));
                cases.push_back(std::move(c2));
            } else {
                FxPackageFixtureSpec def;
                def.name = "default";
                def.time_sec = 0.5;
                def.intensity = 0.8;
                def.expect_nonzero_diff = true;
                def.min_luma_diff = 0.001;
                for (const auto& p : m.params) {
                    def.params[p.id] = p.default_value;
                }
                cases.push_back(std::move(def));
            }
        }

        rep.total_count = static_cast<int>(cases.size());
        rep.passed_count = 0;

        if (m.kind == "video") {
            constexpr uint32_t kW = 128;
            constexpr uint32_t kH = 128;
            constexpr size_t kPixels = static_cast<size_t>(kW) * kH;

            for (const auto& fx : cases) {
                FxPackageFixtureCaseResult cr;
                cr.fixture_name = fx.name;

                std::vector<uint8_t> out_rgba;
                std::string gpu_err;
                const bool ok = active_comp && active_comp->apply_fx_package_rgba_for_test(
                    m.id,
                    golden_img.data(),
                    kW,
                    kH,
                    fx.time_sec,
                    fx.intensity,
                    fx.params,
                    out_rgba,
                    &gpu_err
                );

                if (!ok || out_rgba.size() != golden_img.size()) {
                    cr.passed = false;
                    cr.detail = gpu_err.empty() ? "GPU package render failed" : gpu_err;
                    if (rep.error.empty()) rep.error = cr.detail;
                    rep.cases.push_back(std::move(cr));
                    continue;
                }

                double sum_rgb_diff = 0.0;
                double sum_luma_diff = 0.0;
                double max_diff = 0.0;
                for (size_t i = 0; i < kPixels; ++i) {
                    const size_t o = i * 4;
                    const double sr = golden_img[o] / 255.0;
                    const double sg = golden_img[o + 1] / 255.0;
                    const double sb = golden_img[o + 2] / 255.0;
                    const double dr_v = out_rgba[o] / 255.0;
                    const double dg_v = out_rgba[o + 1] / 255.0;
                    const double db_v = out_rgba[o + 2] / 255.0;

                    const double ar = std::abs(dr_v - sr);
                    const double ag = std::abs(dg_v - sg);
                    const double ab = std::abs(db_v - sb);
                    sum_rgb_diff += (ar + ag + ab) / 3.0;
                    max_diff = std::max(max_diff, std::max(ar, std::max(ag, ab)));

                    const double sl = 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
                    const double dl = 0.2126 * dr_v + 0.7152 * dg_v + 0.0722 * db_v;
                    sum_luma_diff += std::abs(dl - sl);
                }

                const double mean_rgb = sum_rgb_diff / static_cast<double>(kPixels);
                const double mean_luma = sum_luma_diff / static_cast<double>(kPixels);
                cr.mean_abs_diff = mean_rgb;
                cr.max_abs_diff = max_diff;

                if (fx.expect_nonzero_diff) {
                    cr.passed = (mean_rgb >= fx.min_luma_diff && max_diff > 0.0);
                } else {
                    cr.passed = (mean_rgb <= std::max(fx.min_luma_diff, 1e-4));
                }

                std::ostringstream oss;
                oss << std::fixed << std::setprecision(5)
                    << "rgb_diff=" << mean_rgb
                    << " luma_diff=" << mean_luma
                    << " max_diff=" << max_diff
                    << " min_req=" << fx.min_luma_diff
                    << (cr.passed ? " [PASS]" : " [FAIL]");
                cr.detail = oss.str();

                if (cr.passed) {
                    ++rep.passed_count;
                } else if (rep.error.empty()) {
                    rep.error = "Fixture '" + fx.name + "' failed threshold check: " + cr.detail;
                }
                rep.cases.push_back(std::move(cr));
            }
        } else if (m.kind == "transition") {
            constexpr uint32_t kW = 128;
            constexpr uint32_t kH = 128;
            constexpr size_t kPixels = static_cast<size_t>(kW) * kH;
            constexpr double kIdentityMaxDiffTol = 2.0 / 255.0 + 1e-6;
            constexpr double kIdentityMeanDiffTol = 0.005;

            auto compute_rgb_diff = [&](const std::vector<uint8_t>& out_img,
                                        const std::vector<uint8_t>& ref_img,
                                        double& out_mean_rgb,
                                        double& out_max_diff) {
                double sum_rgb = 0.0;
                double mx = 0.0;
                for (size_t i = 0; i < kPixels; ++i) {
                    const size_t o = i * 4;
                    const double ar = std::abs(out_img[o]     / 255.0 - ref_img[o]     / 255.0);
                    const double ag = std::abs(out_img[o + 1] / 255.0 - ref_img[o + 1] / 255.0);
                    const double ab = std::abs(out_img[o + 2] / 255.0 - ref_img[o + 2] / 255.0);
                    sum_rgb += (ar + ag + ab) / 3.0;
                    mx = std::max(mx, std::max(ar, std::max(ag, ab)));
                }
                out_mean_rgb = sum_rgb / static_cast<double>(kPixels);
                out_max_diff = mx;
            };

            for (const auto& fx : cases) {
                FxPackageFixtureCaseResult cr;
                cr.fixture_name = fx.name;

                const double prog = std::clamp(fx.has_progress ? fx.progress : 0.5, 0.0, 1.0);
                std::vector<uint8_t> out_rgba;
                std::string gpu_err;
                const bool ok = active_comp && active_comp->apply_transition_package_rgba_for_test(
                    m.id,
                    trans_img_a.data(),
                    trans_img_b.data(),
                    kW,
                    kH,
                    prog,
                    fx.time_sec,
                    fx.params,
                    out_rgba,
                    &gpu_err
                );

                if (!ok || out_rgba.size() != trans_img_a.size()) {
                    cr.passed = false;
                    cr.detail = gpu_err.empty() ? "GPU transition package render failed" : gpu_err;
                    if (rep.error.empty()) rep.error = cr.detail;
                    rep.cases.push_back(std::move(cr));
                    continue;
                }

                double mean_diff_a = 0.0, max_diff_a = 0.0;
                double mean_diff_b = 0.0, max_diff_b = 0.0;
                compute_rgb_diff(out_rgba, trans_img_a, mean_diff_a, max_diff_a);
                compute_rgb_diff(out_rgba, trans_img_b, mean_diff_b, max_diff_b);

                const bool check_identity_a = fx.expect_identity_a || (prog <= 0.0001);
                const bool check_identity_b = fx.expect_identity_b || (prog >= 0.9999);

                if (check_identity_a) {
                    cr.mean_abs_diff = mean_diff_a;
                    cr.max_abs_diff = max_diff_a;
                    if (fx.max_diff_a >= 0.0) {
                        cr.passed = (mean_diff_a <= fx.max_diff_a + 1e-9 &&
                                     max_diff_a <= std::max(fx.max_diff_a + 1e-6, kIdentityMaxDiffTol));
                    } else {
                        cr.passed = (max_diff_a <= kIdentityMaxDiffTol || mean_diff_a < kIdentityMeanDiffTol);
                    }
                } else if (check_identity_b) {
                    cr.mean_abs_diff = mean_diff_b;
                    cr.max_abs_diff = max_diff_b;
                    if (fx.max_diff_b >= 0.0) {
                        cr.passed = (mean_diff_b <= fx.max_diff_b + 1e-9 &&
                                     max_diff_b <= std::max(fx.max_diff_b + 1e-6, kIdentityMaxDiffTol));
                    } else {
                        cr.passed = (max_diff_b <= kIdentityMaxDiffTol || mean_diff_b < kIdentityMeanDiffTol);
                    }
                } else {
                    cr.mean_abs_diff = std::min(mean_diff_a, mean_diff_b);
                    cr.max_abs_diff = std::max(max_diff_a, max_diff_b);
                    const double base_min = (fx.min_luma_diff > 0.0) ? fx.min_luma_diff : 0.005;
                    const double req_min_a = (fx.min_diff_a >= 0.0) ? fx.min_diff_a : base_min;
                    const double req_min_b = (fx.min_diff_b >= 0.0) ? fx.min_diff_b : base_min;
                    if (fx.expect_nonzero_diff) {
                        bool ok_mid = (mean_diff_a >= req_min_a && mean_diff_b >= req_min_b &&
                                       max_diff_a > 0.0 && max_diff_b > 0.0);
                        if (fx.max_diff_a >= 0.0) {
                            ok_mid = ok_mid && (mean_diff_a <= fx.max_diff_a + 1e-9);
                        }
                        if (fx.max_diff_b >= 0.0) {
                            ok_mid = ok_mid && (mean_diff_b <= fx.max_diff_b + 1e-9);
                        }
                        cr.passed = ok_mid;
                    } else {
                        bool ok_quiet = true;
                        if (fx.max_diff_a >= 0.0) ok_quiet = ok_quiet && (mean_diff_a <= fx.max_diff_a + 1e-9);
                        if (fx.max_diff_b >= 0.0) ok_quiet = ok_quiet && (mean_diff_b <= fx.max_diff_b + 1e-9);
                        if (fx.max_diff_a < 0.0 && fx.max_diff_b < 0.0) {
                            ok_quiet = (std::min(mean_diff_a, mean_diff_b) <= std::max(fx.min_luma_diff, 1e-4));
                        }
                        cr.passed = ok_quiet;
                    }
                }

                std::ostringstream oss;
                oss << std::fixed << std::setprecision(5)
                    << "progress=" << prog
                    << " diff_a=" << mean_diff_a
                    << " max_a=" << max_diff_a
                    << " diff_b=" << mean_diff_b
                    << " max_b=" << max_diff_b
                    << (cr.passed ? " [PASS]" : " [FAIL]");
                cr.detail = oss.str();

                if (cr.passed) {
                    ++rep.passed_count;
                } else if (rep.error.empty()) {
                    rep.error = "Transition fixture '" + fx.name + "' failed threshold check: " + cr.detail;
                }
                rep.cases.push_back(std::move(cr));
            }
        } else if (m.kind == "audio") {
            for (const auto& fx : cases) {
                FxPackageFixtureCaseResult cr;
                cr.fixture_name = fx.name;

                std::string chain;
                std::string err;
                const bool ok = reg.render_audio_filter_chain(m.id, fx.params, fx.intensity, chain, &err);
                if (!ok || chain.empty()) {
                    cr.passed = false;
                    cr.detail = err.empty() ? "Failed to render audio filter chain" : err;
                    if (rep.error.empty()) rep.error = cr.detail;
                } else {
                    cr.passed = true;
                    cr.mean_abs_diff = 0.0;
                    cr.max_abs_diff = 0.0;
                    cr.detail = "chain=" + chain;
                    ++rep.passed_count;
                }
                rep.cases.push_back(std::move(cr));
            }
        } else {
            rep.error = "Unsupported package kind: " + m.kind;
        }

        rep.ok = (rep.total_count > 0 && rep.passed_count == rep.total_count && rep.error.empty());
        reports.push_back(std::move(rep));
    }

    return reports;
}

} // namespace directcut
