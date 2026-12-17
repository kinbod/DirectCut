# DirectCut 83-Tool MCP Complete Catalog

All 83 tools exposed by DirectCut (`native/mcp/src/mcp_schemas.cpp`, protocol version `1.3.0`). Times are always in **seconds**. Video tracks are `V1, V2, ...` (`V1` = bottom; higher tracks overlay lower tracks). Audio tracks are `A1, A2, ...`.

---

## 1. Media Library, Inspection & Organization (12 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 1 | `list_media` | *(none)* | List library assets (`id`, `name`, `kind`, duration, resolution, fps, speech flag, saved notes). |
| 2 | `import_media` | **`paths`** (`string[]`) | Import local media files or directories into the project library (`<= 25` recommended per batch). |
| 3 | `download_media` | **`url`**, `name`, `source_page`, `licence` | Download a music/SFX asset from a direct `https://` URL into the library. |
| 4 | `remove_media` | **`asset_ids`**, `remove_clips` | Remove assets from library (and optionally delete referencing timeline clips, default `true`). |
| 5 | `search_media` | `shows`, `said` | Find library items matching visual tags/notes (`shows`) and/or spoken transcript words (`said`). |
| 6 | `analyze_media` | **`asset_id`**, `moment_length` | Extract best moments (focus, exposure, color, faces, steadiness) or music BPM/beats/bars (cached locally). |
| 7 | `get_transcript` | **`asset_id`**, `words` | Read sentence-level (and word-level when `words: true`) speech timestamps. |
| 8 | `look_at_media` | **`asset_id`**, `frames`, `times` | Inspect an image or evenly/explicitly sampled video contact sheet frames. |
| 9 | `note_media` | **`asset_id`**, **`notes`** | Persist visual scene notes locally so future `list_media` calls return them. |
| 10 | `organize_media` | **`action`** (`create_folder` \| `rename_folder` \| `delete_folder` \| `move_to_folder` \| `hide` \| `unhide` \| `sync_folders` \| `watch_disk` \| `unwatch_disk` \| `list_watched`), `folder_id`, `folder_name`, `disk_path`, `all`, `asset_ids` | Manage library bins, hidden items, and two-way real-time disk folder watchers. |
| 11 | `relink_media` | `asset_id`, `new_path`, `search_dir` | Reconnect offline/moved media explicitly or recursively by filename under `search_dir`. |
| 12 | `transcribe_media` | **`asset_id`**, `clip_id`, `language`, `whisper_bin`, `model_path`, `force`, `vad_fallback`, `apply_to_captions`, `dynamic_sync`, `max_chars_per_line`, `replace_existing` | Run offline speech-to-text (cache -> sidecar `.srt/.vtt` -> in-process **`sherpa-onnx` C-API** `SenseVoice-Small` / `Paraformer` + `Silero-VAD` ~80× RT -> `whisper.cpp` -> pure C++ VAD fallback) and bind dynamically (`dynamic_sync: true`) or write aligned single-page captions. |

---

## 2. Project Lifecycle, Timeline, Script & Multicam Editing (25 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 13 | `get_project` | *(none)* | Read sequence geometry (`width`, `height`, `fps`, `hdr`), tracks, clips, grades, FX, transitions, captions. |
| 14 | `new_project` | `title`, `width`, `height`, `fps`, `hdr` | Create a fresh empty project (resets timeline, library, undo history). |
| 15 | `open_project` | **`path`** | Open an existing `.room`, `.dcut`, or `.cutplay` project from disk. |
| 16 | `save_project` | `path` | Save current project to its path or Save As to a new `.room` / `.dcut` path. |
| 17 | `set_sequence` | `width`, `height`, `fps`, `hdr` | Modify canvas resolution, frame rate, and HDR flag. |
| 18 | `add_track` | **`kind`** (`video` \| `audio`) | Append a new empty video or audio track above existing tracks. |
| 19 | `delete_track` | **`track`**, `force` | Delete track (`V2..Vn`, `A2..An`), keeping at least one `V` and one `A` track. |
| 20 | `add_clip` | **`asset_id`**, `start`, `track`, `source_start`, `duration`, `gain_db`, `clip_id` | Place library asset onto timeline; video with audio spawns a linked A/V clip pair. |
| 21 | `add_title` | **`text`**, `start`, `duration`, `track`, `size`, `x`, `y`, `color`, `bold`, `fade_in`, `fade_out`, `animation`, `animation_duration`, `animation_loop`, `animation_accent`, `secondary_text` | Add text title clip onto a free track above `V1`; supports 12 pro text animations. |
| 22 | `add_solid` | `color`, `start`, `duration`, `track` | Add solid color card/flash/background clip. |
| 23 | `move_clip` | **`clip_id`**, `start`, `track` | Move clip (and linked pair) to new start time / track of same kind. |
| 24 | `trim_clip` | **`clip_id`**, `start`, `end`, `ripple` | Adjust in/out edges of clip (and linked pair), optionally rippling downstream clips. |
| 25 | `split_clip` | **`clip_id`**, **`at`** | Blade-split clip (and linked pair + exact de Casteljau keyframes) into left & right pieces. |
| 26 | `delete_clips` | **`clip_ids`**, `ripple` | Delete clips (and linked pairs), optionally closing gaps via ripple. |
| 27 | `duplicate_clip` | **`clip_id`**, `start` | Duplicate clip (and linked pair) at another timeline timestamp. |
| 28 | `close_gaps` | `track` | Close empty black/silent gaps on one track or all unlocked tracks. |
| 29 | `set_speed` | **`clip_id`**, **`speed`** (`0.05..100`), `preserve_pitch` | Change playback speed with WSOLA pitch preservation. Always call right after `add_clip`! |
| 30 | `set_speed_ramp` | **`clip_id`**, `speed`, `from`, `to`, `ease`, `around`, `remove` | Apply or clear smooth speed ramp over a sub-interval. |
| 31 | `freeze_frame` | **`clip_id`**, `at`, `seconds` | Split at `at` and insert held freeze frame, shifting downstream clips right. |
| 32 | `reverse_clip` | **`clip_id`** | Toggle reverse playback on clip and linked audio. |
| 33 | `detach_audio` | **`clip_id`** | Unlink video clip from its linked audio clip. |
| 34 | `set_marker` | `marker_id`, `time`, `name`, `color` (`amber`\|`green`\|`blue`\|`red`\|`purple`\|`white` or any `#RGB`/`#RRGGBB` Hex, normalized to `#RRGGBB`) | Create or update a timeline marker with named or arbitrary Hex color. |
| 35 | `delete_markers` | `marker_ids`, `all` | Remove specified or all timeline markers. |
| 36 | `set_in_out` | `in`, `out`, `clear` | Set or clear timeline in/out playback & export bounds. |
| 37 | `set_track` | **`track`**, `hidden`, `muted`, `solo`, `locked`, `gain_db`, `duck_under`, `duck_db` | Configure track visibility, mute, solo, lock, gain, and automatic sidechain ducking. |

*(Additional timeline/text/multicam tools #38–42 also live in Group 2/5 below depending on workflow grouping; all 83 tools are enumerated sequentially `#1..#83` in this catalog.)*

---

## 3. Text-Based Editing, Script Editing, Captions & Macros (8 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 38 | `script_edit` | **`action`** (`read` \| `plan` \| `apply`), `markdown`, `script_stamp`, `cut_pad_sec` | Export/validate/atomically apply frame-free `timeline.md` edits across linked A/V in 1 Undo step. |
| 39 | `transcript_edit` | **`action`** (`get_words` \| `delete_words` \| `clean_fillers` \| `compress_silences`), `clip_id`, `word_ids` (using `word_id` from `get_words`), `cut_pad_sec`, `languages`, `dry_run`, `mode`, `max_pause_sec`, `min_pause_sec` | Word-level text deletion, EN/ZH filler cleanup, and pause compression synced to linked A/V. |
| 40 | `remove_silences` | `clip_id`, `track`, `threshold_db`, `min_silence_sec`, `padding_sec`, `dry_run` | Pure C++20 48kHz RMS/Silero-VAD silence detector and linked ripple jump-cutter. |
| 41 | `set_captions` | `action` (`list_presets`), `clip_ids`, `remove`, `size`, `position`, `max_chars_per_line` (`12..80` cols, `0`/null=auto 26 portrait / 36 landscape), `highlight`, `text_color`, `highlight_color`, `outline`, `outline_width`, `outline_color`, `preset` (19 presets incl. `cinema_clean`), `motion` (`none`\|`fade_up`\|`pop`\|`word_pop`\|`karaoke_pulse`), `anchor` (`3x3`), `pill_bg`, `pill_color`, `pill_radius`, `bilingual_enabled`, `bilingual_lines`, `translation_fingerprint`, `update_fingerprint`, `clear_bilingual`, `hidden`, `clear_overrides`, `edit`, `overrides`, `fixes`, `clear_fixes` | Add, style, control anti-pileup line width (`max_chars_per_line`), atomically replace (`clear_overrides: true`), word-fix, or toggle bilingual captions with UTF-16 `djb2` staleness guard. |
| 42 | `import_export_captions` | **`action`** (`import` \| `export`), `path`, `format` (`srt` \| `vtt`), `replace`, `apply_fixes` | Import or export `.srt` / `.vtt` caption files (UTF-8 BOM supported). |
| 43 | `set_title_style` | `action` (`set` \| `list_animations` \| `list_fonts`), `query` (font substring filter), `clip_id`, `text`, `font`, `size`, `bold`, `color`, `x`, `y`, `outline`, `outline_color`, `outline_width`, `shadow`, `shadow_color`, `shadow_opacity`, `shadow_blur`, `shadow_distance`, `animation`, `animation_duration`, `animation_loop`, `animation_accent`, `secondary_text` | Update title typography, outline/shadow, and **12 pro text animations**, or enumerate installed OS system fonts (`list_fonts`). |
| 44 | `set_solid_color` | **`clip_id`**, `color` | Update color of an existing solid clip. |
| 45 | `quick_timeline_ops` | **`action`** (`even_out_audio` \| `crop_project` \| `reverse_copy` \| `slip`), `clip_ids`, `target_lufs`, `start`, `end`, `clip_id`, `slip_delta`, `insert_at` | One-click NLE macros: BS.1770-4 loudness leveling, project crop, independent reverse copy, and Slip edit. |

---

## 4. Visual FX, Color, Keyframes, Layouts, Tracking & Multicam (12 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 46 | `set_grade` | **`clip_ids`** (`["*"]` supported), `look`, `look_intensity`, `exposure`, `contrast`, `saturation`, `temperature`, `tint`, `shadows`, `midtones`, `highlights`, `shadows_level`, `midtones_level`, `highlights_level`, `enabled`, `reset` | Adjust color grading, 3-way color wheels, tonal levels, 14 built-in looks, or `.cube` 3D LUTs. |
| 47 | `list_looks` | *(none)* | Return all 14 built-in film looks accepted by `set_grade.look`. |
| 48 | `set_transition` | **`clip_id`**, **`kind`** (16 WGSL transitions or `"none"`), `duration` | Set GPU transition from preceding touching clip on same track (`dissolve`, `dipToBlack`, `wipe`, `whipPanLeft`, `whipPanRight`, `anticipationZoom`, `impactShake`, `rackFocus`, `burnDissolve`, `pageCurl`, `glitchCut`, `flashWhite`, `zoomBlur`, `slideLeft`, `slideUp`, `irisCircle`). |
| 49 | `set_effects` | **`clip_id`**, `hue_saturation`, `levels`, `mask`, `green_screen`, `portrait_matte` (`{on, mode: "cutout"\|"text_behind", threshold, feather, erode}`), `drop_shadow`, `voice_isolation` | Configure classic effects + green-screen-free AI portrait matting & `text_behind` sandwiching. |
| 50 | `set_fx_stack` | **`action`** (`list_presets` \| `get` \| `add` \| `update` \| `remove` \| `reorder` \| `clear`), `clip_id`, `fx_id`, `index`, `kind` (18 WGSL FX), `enabled`, `intensity`, `params`, `fx_ids`, `from_index`, `to_index` | Stack/reorder/bypass 18 per-clip WGSL FX (`mosaic`, `gaussian_blur`, `magnifier`, `luma_key`, `handheld_shake`, `tilt_shift`, `glow`, `glitch`, `rgb_split`, `light_leak`, `film_grain`, `vignette`, `duotone`, `fisheye`, `clarity`, `posterize`, `halation`, `sharpen`). |
| 51 | `set_transform` | **`clip_id`**, `scale`, `scale_x`, `scale_y`, `rotation`, `x`, `y`, `focus_x`, `focus_y`, `zoom`, `zoom_from`, `zoom_seconds`, `zoom_start`, `zoom_smooth`, `x_move`/`y_move`..., `reset` | Position, non-uniform scale, rotation, and Ken Burns animated zoom/pan/tilt. |
| 52 | `manage_keyframes` | **`action`** (`get` \| `set` \| `remove` \| `clear` \| `evaluate`), **`clip_id`**, `property` (`x`\|`y`\|`scale`\|`scale_x`\|`scale_y`\|`rotation`\|`opacity`\|`volume`\|`blur`), `time`, `value`, `easing` (`linear`\|`ease_in`\|`ease_out`\|`ease_in_out`\|`bezier`), `handle_out`, `handle_in`, `points`, `replace`, `index`, `tolerance`, `times` | Keyframe 9 properties with cubic Bezier handles and exact `de Casteljau` clip splitting. |
| 53 | `apply_layout_and_reframe` | **`action`** (`list_layouts` \| `set_flex_crop` \| `set_background_fill` \| `apply_named_layout` \| `auto_reframe` \| `set_pixel_slot`), `clip_id`, `clip_ids`, `layout` (`split_2h`, `split_2v`, `pip_br/bl/tr/tl`, `grid_2x2`, `side_by_side_3`), `x`, `y`, `width`, `height`, `focus_y`, `top`/`bottom`/`left`/`right`/`corner_radius`, `mode`, `blur_radius`, `dim`, `color`, `target_aspect`, `shape`, `sample_step_sec`, `ema_alpha`, `dry_run` | Apply 8 multi-track layouts, FlexCrop, BackgroundFill, Auto-Reframe, and exact canvas pixel slots (`set_pixel_slot`). |
| 54 | `track_and_safe_zones` | **`action`** (`analyze_safe_zones` \| `apply_caption_avoidance` \| `place_in_safe_zone` \| `track_object`), `time`, `clip_id`, `zone_index`, `include_saliency_clutter`, `extra_occupied`, `init_cx`, `init_cy`, `box_w`, `box_h`, `step_sec`, `start_offset`, `duration`, `apply_to_clip_id`, `apply_keyframes`, `mode` (`follow`\|`center`), `dry_run` | Compute Top-3 empty zones on `18x32` face+saliency grid, auto-reposition captions/titles, or run pyramid NCC object tracking. |
| 55 | `multicam_edit` | **`action`** (`list_groups` \| `create_group` \| `sync_audio` \| `switch_cam` \| `dissolve_group`), `group_id`, `name`, `asset_ids`, `sync_method` (`auto`\|`timecode`\|`creation_time`\|`audio`\|`manual`), `auto_sync`, `place_on_timeline`, `track`, `start`, `duration`, `angle_index`, `time`, `keep_master_audio` | Synchronize multiple camera angles (3-tier) and perform reversible live camera switching. |
| 56 | `copy_attributes` | **`source_clip_id`**, **`target_clip_ids`**, `items` | Copy color grade, effects, transform, and/or audio settings across multiple clips. |
| 57 | `ffmpeg_filter` | **`action`** (`inspect_capabilities` \| `list_presets` \| `set_clip_filter` \| `set_master_filter` \| `set_subtitle_engine` \| `run_graph`), `clip_id`, `vf`, `af`, `clear`, `engine` (`native`\|`ffmpeg_ass`), `inputs`, `filter_complex`, `maps`, `output_path`, `video_codec`, `audio_codec`, `fps`, `bitrate_kbps`, `extra_output_args`, `timeout_sec` | Inspect FFmpeg 9.1 `libavfilter`, set clip/master FFmpeg filters, switch subtitle burn-in engine, or run controlled `filter_complex` graphs. |

---

## 5. Audio, Scopes, QA Review & Export (9 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 58 | `set_audio` | **`clip_id`**, `gain_db` (`-60..12`), `fade_in`, `fade_out`, `fade_in_curve`, `fade_out_curve` | Adjust clip gain and envelope fade curves (`linear`\|`easeIn`\|`easeOut`\|`smooth`). |
| 59 | `measure_loudness` | `range_only` | Measure integrated BS.1770-4 loudness (`LUFS`) and 4x oversampled True Peak (`dBTP`). |
| 60 | `get_frame` | `time` | Render current timeline frame (default playhead, 640px longest side) as image payload. |
| 61 | `get_histogram` | `time` | Compute 64-bin Rec.709 luma histogram & `p5`/`p50`/`p95`/clipping percentiles. |
| 62 | `get_scopes` | `time`, `mode`, `include_grids` | 3-in-1 Video Scopes (64-bin Luma Histogram, `128x64` Waveform, `128x64` RGB Parade) + color-cast diagnosis. |
| 63 | `get_telemetry` | `action`, `asset_id`, `hdr16f_preview` | Live 32-slot audio meters, voice-isolation progress, GPU Staging Ring stats, and 16F HDR toggle. |
| 64 | `verify_export_qa` | **`path`**, `expected_width`, `expected_height`, `expected_fps`, `target_lufs`, `max_static_shot_sec` (`4.2`), `overexposure_luma_pct` (`12.0`), `subtitle_jump_ratio` (`0.06`), `cut_times`, `include_cut_contact_sheet` | Single-pass FFmpeg + BS.1770-4 QA scan returning `0..100` score, `issues[]`, and structured `repair_patches[]`. |
| 65 | `view_contact_sheet` | `source` (`timeline`\|`asset`\|`file`), `asset_id`, `path`, `preset` (`custom`\|`review_36`\|`review_108`), `start`, `end`, `count` (`1..108`), `cols` (`1..8`), `frames_per_sheet` (`1..36`), `tile_width` (`120..640`), `jpeg_quality` (`2..15`), `output_dir` | Render paginated labeled JPEG contact sheets (`review_sheet_01.jpg..NN.jpg`) from timeline, asset, or exported file. |
| 66 | `export` | `name`, `output_path`, `format` (`video`\|`mp4`\|`mov`\|`audio`\|`wav`\|`fcpxml`), `shape` (`original`\|`vertical`\|`square`\|`portrait`), `height`, `codec` (`h264`\|`hevc`\|`hevc10`\|`prores422hq`\|`prores4444`), `color_space` (`sdr`\|`hlg`\|`pq`), `quality` (`high`\|`web`), `include_audio`, `no_audio`, `upscale_fsr1`, `loudness`, `range_only`, `reframe_x`, `reframe_y`, `mastering_engine` (`ffmpeg_avfilter`\|`native`), `subtitle_engine` (`native`\|`ffmpeg_ass`), `wait` | Export broadcast MP4/MOV/WAV/FCPXML 1.10 with FFmpeg `alimiter`, `libass`, and FSR 1.0 support. |
| 67 | `export_status` | `action` (`status`\|`list`\|`cancel`\|`clear_finished`\|`default_dir`\|`show_in_folder`), `job_id`, `path`, `open_os`, `dry_run`, `cancel` | Monitor/cancel/clear export jobs, query default export folder (`default_dir`), or reveal an exported file in the OS file manager (`show_in_folder`). |

---

## 6. AI Director, Safety Sandbox, Health, Models & Desktop UI Control (16 Tools)

| # | Tool | Key Parameters | Purpose |
| :--- | :--- | :--- | :--- |
| 68 | `auto_edit` | `target_seconds` | Auto-assemble a rough cut from library media (best moments, matched exposure, beat-synced). |
| 69 | `magic_director` | **`action`**, `prompt`, `effort`, `playhead`, `selected_clip_id`, `execute`, `engine_mode`, `model`, `base_url` | Offline Magic Fast-Path & Choreographer V2 multi-wave DAG planner/executor + intent slot compiler. |
| 70 | `draft_session` | **`action`** (`open`\|`diff`\|`commit`\|`discard`\|`list`), `token` | Manage isolated `?draft=` speculative editing sandboxes with live Ghost Clip diffing. |
| 71 | `batch_edit` | **`steps`** (`{tool, arguments}[]`, max 64), `stop_on_error` | Execute up to 64 tools atomically in one transaction (automatic full rollback on error unless `stop_on_error: false`). |
| 72 | `manage_versions` | **`action`** (`list`\|`save`\|`restore`\|`delete`), `version_id`, `name`, `kind` (`manual`\|`auto`), `project_key` | Named manual & SHA-256 deduplicated milestone project snapshots (`restore` auto-backs up first; blocked in Draft). |
| 73 | `project_health_check` | `auto_fix`, `fix_codes`, `prune_unused_media`, `check_loudness` | Audit 7 project integrity categories (missing media, gaps, orphan links, muting, title safe area, loudness) & auto-fix. |
| 74 | `history` | **`action`** (`undo` \| `redo`) | Undo or redo the latest atomic timeline step (200-step stack). |
| 75 | `playback` | **`action`** (`play` \| `pause` \| `toggle` \| `seek`), `time` | Control live preview transport & playhead position. |
| 76 | `get_workspace_state` | *(none)* | Read hardware engine capabilities, OS paths (`default_export_dir`, `models_dir`), project metadata, playback status, undo depth, draft count & live UI state. |
| 77 | `set_ui_state` | `selected_clip_id`, `tool`, `active_tool`, `theme`, `language` (`en`\|`zh-CN`\|`ja`\|`fr`\|`de`\|`ko`), `strip_mode`, `snap`, `sticky`, `media_filter`, `active_folder`, `show_hidden_media`, `search_query`, `modal`, `scope_mode`, `show_guides`, `show_safe_zones`, `time_style`, `auto_save`, `hide_magic`, `audio_scrub`, `carry_overlays`, `fullscreen`, `magic_engine`, `magic_effort`, `toast`, `clipboard_text`, `reveal_path`, `dialog` (12 native OS file/folder/save dialogs), `dialog_default_path`, `dialog_title`, `open_os`, `dry_run` | Control live DirectCut Desktop UI, write OS clipboard, reveal local files/folders, and invoke all 12 native OS open/save dialogs (non-blocking structured guidance in headless CLI). |
| 78 | `load_demo_media` | *(none)* | Load built-in sample media pack (16:9/9:16/2:3/1:1 video, images, green screen, 124 BPM music). |
| 79 | `case_library` | **`action`**, `case_id`, `animate` | List or load any of the 5 built-in community case study multi-track projects. |
| 80 | `model_manager` | **`action`** (`list` \| `status` \| `activate` \| `register_local` \| `delete` \| `download` \| `set_mirror` \| `set_onnx_runtime` \| `set_sherpa_onnx_runtime` \| `open_folder`), `model_id`, `path`, `dll_path`, `copy`, `activate`, `remove_file`, `mirror`, `expected_sha256`, `open_os`, `dry_run` | Manage 11 built-in models (`sherpa-sensevoice-small-int8`, `sherpa-paraformer-zh-int8`, `silero-vad`, `onnx-modnet-portrait`, `onnx-yunet-face`, `onnx-clip-vit-b32-visual`, `onnx-aesthetic-v2`, `whisper-*`), hot-switch `onnxruntime`/`sherpa-onnx-c-api` DLLs, or inspect/open the local models folder (`open_folder`). |
| 81 | `manage_tabs` | **`action`**, `tab_id`, `index`, `title`, `force` | List, open, switch, or close multi-project tabs and inspect crash recovery snapshots. |
| 82 | `manage_shortcuts` | **`action`**, `action_id`, `shortcut`, `all` | Inspect, rebind (auto-resolving conflicts), or reset desktop keyboard shortcuts. |
| 83 | `app_updater` | **`action`**, `enabled` | Check updates, toggle auto-check, trigger install when packaged, and read DirectCut / FFmpeg LGPL metadata. |
