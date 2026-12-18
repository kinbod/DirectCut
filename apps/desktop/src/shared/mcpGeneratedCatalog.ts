// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
//
// AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.
// Source of Truth: schemas/mcp-tools.ssot.json
// Regenerate via:  node scripts/codegen-mcp-schema.mjs --write

/**
 * DirectCut SSOT MCP Tool Catalog (Zero-Drift Generated Metadata).
 * Zero Electron/DOM/runtime dependencies so Node 22 `--experimental-strip-types`,
 * Vite, and TypeScript (`strict: true`) all load cleanly.
 */

export const MCP_SSOT_VERSION = '1.5.0' as const
export const MCP_SSOT_TOOL_COUNT = 97 as const
export const MCP_SSOT_SHA256 = '81845e9a4a8798057b6ab9f35d846a2c4151091f3bec83d357f1563ef7ab4331' as const

export const MCP_TOOL_CATEGORIES = [
  'project',
  'media',
  'timeline',
  'titles_captions',
  'color',
  'effects',
  'audio',
  'ai',
  'export',
  'workspace'
] as const

export type McpToolCategory = (typeof MCP_TOOL_CATEGORIES)[number]

export type McpToolName =
  | 'get_project'
  | 'list_media'
  | 'import_media'
  | 'download_media'
  | 'analyze_media'
  | 'get_transcript'
  | 'look_at_media'
  | 'note_media'
  | 'get_frame'
  | 'add_clip'
  | 'add_title'
  | 'move_clip'
  | 'trim_clip'
  | 'set_speed'
  | 'set_speed_ramp'
  | 'set_captions'
  | 'split_clip'
  | 'delete_clips'
  | 'set_grade'
  | 'list_looks'
  | 'set_audio'
  | 'set_transition'
  | 'add_track'
  | 'set_sequence'
  | 'playback'
  | 'history'
  | 'auto_edit'
  | 'save_project'
  | 'export'
  | 'export_status'
  | 'search_media'
  | 'set_marker'
  | 'delete_markers'
  | 'set_in_out'
  | 'set_effects'
  | 'set_transform'
  | 'set_title_style'
  | 'freeze_frame'
  | 'reverse_clip'
  | 'detach_audio'
  | 'duplicate_clip'
  | 'set_track'
  | 'add_solid'
  | 'set_solid_color'
  | 'new_project'
  | 'open_project'
  | 'load_demo_media'
  | 'remove_media'
  | 'delete_track'
  | 'close_gaps'
  | 'get_histogram'
  | 'measure_loudness'
  | 'draft_session'
  | 'set_ui_state'
  | 'get_workspace_state'
  | 'batch_edit'
  | 'organize_media'
  | 'remove_silences'
  | 'get_scopes'
  | 'import_export_captions'
  | 'copy_attributes'
  | 'project_health_check'
  | 'relink_media'
  | 'transcribe_media'
  | 'case_library'
  | 'model_manager'
  | 'magic_director'
  | 'manage_tabs'
  | 'get_telemetry'
  | 'quick_timeline_ops'
  | 'manage_shortcuts'
  | 'app_updater'
  | 'script_edit'
  | 'transcript_edit'
  | 'verify_export_qa'
  | 'view_contact_sheet'
  | 'manage_versions'
  | 'set_fx_stack'
  | 'manage_keyframes'
  | 'apply_layout_and_reframe'
  | 'track_and_safe_zones'
  | 'multicam_edit'
  | 'ffmpeg_filter'
  | 'manage_shape'
  | 'set_clip_motion'
  | 'manage_transition_clip'
  | 'sound_library'
  | 'merge_clips'
  | 'manage_timelines'
  | 'manage_masks'
  | 'enhance_and_stabilize'
  | 'separate_vocals'
  | 'generate_speech'
  | 'record_voiceover'
  | 'manage_proxies'
  | 'interactive_matte'
  | 'manage_fx_packages'

export interface McpSsotToolMeta {
  readonly index: number
  readonly name: McpToolName
  readonly title: string
  readonly category: McpToolCategory
  readonly description: string
  readonly readOnlyHint: boolean
  readonly requiredParams: readonly string[]
  readonly paramNames: readonly string[]
}

export const MCP_SSOT_TOOLS: readonly McpSsotToolMeta[] = [
  {
    index: 1,
    name: 'get_project',
    title: 'Get project',
    category: 'project',
    description: 'The sequence (size, frame rate, length), tracks, and every clip with its id, track, times, source, grade, sound and transition.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: []
  },
  {
    index: 2,
    name: 'list_media',
    title: 'List media',
    category: 'media',
    description: 'Everything in the library: id, name, kind (video, audio, image), length, size, frame rate, what it shows, whether people talk in it, and saved notes.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: []
  },
  {
    index: 3,
    name: 'import_media',
    title: 'Import media',
    category: 'media',
    description: 'Adds files or folders to the library.',
    readOnlyHint: false,
    requiredParams: ['paths'],
    paramNames: ['paths']
  },
  {
    index: 4,
    name: 'download_media',
    title: 'Download media',
    category: 'media',
    description: 'Downloads one music or sound file from a direct https URL and adds it to the library.',
    readOnlyHint: false,
    requiredParams: ['url', 'source_page', 'licence'],
    paramNames: ['licence', 'name', 'source_page', 'url']
  },
  {
    index: 5,
    name: 'analyze_media',
    title: 'Analyze media',
    category: 'media',
    description: 'For a video or photo: its best moments, scored for focus, exposure, color, faces and steadiness. For music: tempo, beats and bar starts. Local & cached.',
    readOnlyHint: true,
    requiredParams: ['asset_id'],
    paramNames: ['asset_id', 'moment_length']
  },
  {
    index: 6,
    name: 'get_transcript',
    title: 'Get transcript',
    category: 'titles_captions',
    description: 'What\'s said in a video or sound file: sentences and pauses with file timestamps (and word times if requested).',
    readOnlyHint: true,
    requiredParams: ['asset_id'],
    paramNames: ['asset_id', 'words']
  },
  {
    index: 7,
    name: 'look_at_media',
    title: 'Look at media',
    category: 'media',
    description: 'Shows you a library item: a photo, or timestamped frames from across a video in a grid.',
    readOnlyHint: true,
    requiredParams: ['asset_id'],
    paramNames: ['asset_id', 'frames', 'times']
  },
  {
    index: 8,
    name: 'note_media',
    title: 'Note what\'s in media',
    category: 'media',
    description: 'Saves what you saw in a library item locally so list_media returns it next time.',
    readOnlyHint: false,
    requiredParams: ['asset_id', 'notes'],
    paramNames: ['asset_id', 'notes']
  },
  {
    index: 9,
    name: 'get_frame',
    title: 'Get frame',
    category: 'export',
    description: 'A picture of the cut at a time (default: playhead), 640 pixels on its longer side.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['time']
  },
  {
    index: 10,
    name: 'add_clip',
    title: 'Add clip',
    category: 'timeline',
    description: 'Places a library item onto the timeline. A video with sound brings its audio, linked.',
    readOnlyHint: false,
    requiredParams: ['asset_id'],
    paramNames: ['asset_id', 'clip_id', 'copy_from_clip_id', 'copy_transform', 'copy_transform_offset', 'duration', 'gain_db', 'source_start', 'start', 'track']
  },
  {
    index: 11,
    name: 'add_title',
    title: 'Add title',
    category: 'titles_captions',
    description: 'Adds a text title clip onto a free video track above V1. Returns {clip_id, added: {id, track, start, end}, clips: [...]}.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['animation', 'animation_accent', 'animation_duration', 'animation_loop', 'background', 'bold', 'color', 'duration', 'fade_in', 'fade_out', 'preset', 'secondary_text', 'size', 'start', 'text', 'track', 'writing_direction', 'x', 'y']
  },
  {
    index: 12,
    name: 'move_clip',
    title: 'Move clip',
    category: 'timeline',
    description: 'Moves a clip (and anything linked to it) in time, and optionally to another track of the same kind.',
    readOnlyHint: false,
    requiredParams: ['clip_id', 'start'],
    paramNames: ['clip_id', 'start', 'track']
  },
  {
    index: 13,
    name: 'trim_clip',
    title: 'Trim clip',
    category: 'timeline',
    description: 'Moves a clip\'s start and/or end edge on the timeline (and its linked clip\'s), optionally rippling downstream clips.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id', 'end', 'ripple', 'start']
  },
  {
    index: 14,
    name: 'set_speed',
    title: 'Set speed',
    category: 'timeline',
    description: 'Changes playback speed of a clip and its linked sound (0.05..100), with optional WSOLA pitch preservation.',
    readOnlyHint: false,
    requiredParams: ['clip_id', 'speed'],
    paramNames: ['clip_id', 'preserve_pitch', 'speed']
  },
  {
    index: 15,
    name: 'set_speed_ramp',
    title: 'Set speed ramp',
    category: 'timeline',
    description: 'Applies or removes a smooth or multi-point hand-drawn speed ramp (or 6 built-in presets) on a clip (and its linked sound).',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['around', 'clip_id', 'curve_points', 'ease', 'from', 'preset', 'remove', 'speed', 'to']
  },
  {
    index: 16,
    name: 'set_captions',
    title: 'Set captions',
    category: 'titles_captions',
    description: 'Adds, styles (19 viral presets including cinema_clean, 5 motions, 3x3 anchors, pill background, customizable max_chars_per_line anti-pileup pagination, bilingual subtitles, one_click_styled auto-captions & staleness fingerprint), edits, word-fixes or removes speech captions synced to captioned clips.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['action', 'anchor', 'bilingual_enabled', 'bilingual_lines', 'clear_bilingual', 'clear_fixes', 'clear_overrides', 'clip_ids', 'edit', 'fixes', 'hidden', 'highlight', 'highlight_color', 'language', 'max_chars_per_line', 'motion', 'one_click_styled', 'outline', 'outline_color', 'outline_width', 'overrides', 'pill_bg', 'pill_color', 'pill_radius', 'position', 'preset', 'remove', 'size', 'text_color', 'translation_fingerprint', 'update_fingerprint']
  },
  {
    index: 17,
    name: 'split_clip',
    title: 'Split clip',
    category: 'timeline',
    description: 'Cuts a clip (and its linked clip) in two with the blade. Returns left and right pieces.',
    readOnlyHint: false,
    requiredParams: ['clip_id', 'at'],
    paramNames: ['at', 'clip_id']
  },
  {
    index: 18,
    name: 'delete_clips',
    title: 'Delete clips',
    category: 'timeline',
    description: 'Deletes clips and anything linked to them.',
    readOnlyHint: false,
    requiredParams: ['clip_ids'],
    paramNames: ['clip_ids', 'ripple']
  },
  {
    index: 19,
    name: 'set_grade',
    title: 'Color',
    category: 'color',
    description: 'Adjusts Color Grade (look, .cube 3D LUT, exposure, contrast, saturation, temperature, tint, 3-way color wheels and tonal levels) for video/image clips.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['clip_id', 'clip_ids', 'contrast', 'enabled', 'exposure', 'highlights', 'highlights_level', 'look', 'look_intensity', 'midtones', 'midtones_level', 'reset', 'saturation', 'shadows', 'shadows_level', 'temperature', 'tint']
  },
  {
    index: 20,
    name: 'list_looks',
    title: 'List looks',
    category: 'color',
    description: 'Lists all 36 built-in film & cinema looks for set_grade (Classic Chrome, Portra 400, Kodak 2383, Fuji Eterna, Cyberpunk Neon, Noir Contrast, Hong Kong 90s, and more).',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: []
  },
  {
    index: 21,
    name: 'set_audio',
    title: 'Set level and fades',
    category: 'audio',
    description: 'Sets a clip\'s gain_db (-60..12), fade_in / fade_out durations and fade curves.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id', 'fade_in', 'fade_in_curve', 'fade_out', 'fade_out_curve', 'gain_db']
  },
  {
    index: 22,
    name: 'set_transition',
    title: 'Set transition',
    category: 'effects',
    description: 'Sets one of 32 built-in real-time WGSL cinematic transitions or an open declarative dual-texture transition package (package_id + params) into a clip from the touching clip before it on the same track (accepts camelCase or snake_case).',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id', 'duration', 'kind', 'package_id', 'params']
  },
  {
    index: 23,
    name: 'add_track',
    title: 'Add track',
    category: 'timeline',
    description: 'Adds an empty video or audio track on top of existing ones.',
    readOnlyHint: false,
    requiredParams: ['kind'],
    paramNames: ['kind']
  },
  {
    index: 24,
    name: 'set_sequence',
    title: 'Set sequence',
    category: 'project',
    description: 'Sets the sequence width, height, fps, HDR flag, and timeline behavior flags (frame_quantize, magnetic_timeline, linkage).',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['fps', 'frame_quantize', 'hdr', 'height', 'linkage', 'magnetic_timeline', 'width']
  },
  {
    index: 25,
    name: 'playback',
    title: 'Playback',
    category: 'workspace',
    description: 'Play, pause or seek the playhead.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'time']
  },
  {
    index: 26,
    name: 'history',
    title: 'Undo or redo',
    category: 'project',
    description: 'Undoes or redoes the last edit step.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action']
  },
  {
    index: 27,
    name: 'auto_edit',
    title: 'Auto edit',
    category: 'ai',
    description: 'Builds a whole cut automatically from library media: best moments, exposure matched, cut to song beats if present.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['target_seconds']
  },
  {
    index: 28,
    name: 'save_project',
    title: 'Save project',
    category: 'project',
    description: 'Saves the project to its existing .room/.dcut path, or saves as a new .room or .dcut file when `path` is provided.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['path']
  },
  {
    index: 29,
    name: 'export',
    title: 'Export',
    category: 'export',
    description: 'Exports the cut to MP4/MOV video (H.264, HEVC, 10-bit HEVC HDR, AV1 8/10-bit, Apple ProRes 422 HQ / 4444), 24-bit WAV audio, or FCPXML 1.10 project interchange.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['codec', 'color_space', 'format', 'height', 'include_audio', 'loudness', 'mastering_engine', 'name', 'no_audio', 'output_path', 'quality', 'range_only', 'reframe_x', 'reframe_y', 'shape', 'subtitle_engine', 'upscale_fsr1', 'wait']
  },
  {
    index: 30,
    name: 'export_status',
    title: 'Export status & queue',
    category: 'export',
    description: 'Lists recent and running export jobs with realtime progress, cancels a running export, clears finished items, queries the default export directory, or reveals an exported file in the OS file manager.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['action', 'cancel', 'dry_run', 'job_id', 'open_os', 'path']
  },
  {
    index: 31,
    name: 'search_media',
    title: 'Search media',
    category: 'media',
    description: 'Finds library items by what they show (scene tags/notes) and/or what is said in them (transcripts).',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['said', 'shows']
  },
  {
    index: 32,
    name: 'set_marker',
    title: 'Set marker',
    category: 'timeline',
    description: 'Adds a marker on the timeline or updates an existing marker by marker_id.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['color', 'marker_id', 'name', 'time']
  },
  {
    index: 33,
    name: 'delete_markers',
    title: 'Delete markers',
    category: 'timeline',
    description: 'Removes specified markers or all markers.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['all', 'marker_ids']
  },
  {
    index: 34,
    name: 'set_in_out',
    title: 'Set in and out',
    category: 'timeline',
    description: 'Sets or clears the timeline in/out playback and export range.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['clear', 'in', 'out']
  },
  {
    index: 35,
    name: 'set_effects',
    title: 'Hue/saturation, levels, mask, green screen, AI portrait matte, drop shadow and voice isolation',
    category: 'effects',
    description: 'Configures or removes hue_saturation, levels, mask (with x, y, width, height, rotation, feather, corners, shadow, keep_outside, and inward erode 0..100), green_screen, portrait_matte (green-screen-free AI cutout or one-click \'text_behind\' person layering), drop_shadow and voice_isolation effects.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['blend_mode', 'clip_id', 'drop_shadow', 'green_screen', 'hue_saturation', 'levels', 'mask', 'portrait_matte', 'voice_isolation']
  },
  {
    index: 36,
    name: 'set_transform',
    title: 'Position, scale, rotation and zoom',
    category: 'effects',
    description: 'Moves, scales (uniform or non-uniform scale_x/scale_y), flips (flip_h/flip_v), rotates (degrees) and animates zoom / pan / tilt on a video, image, solid or shape clip.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['blend_mode', 'clip_id', 'flip_h', 'flip_v', 'focus_x', 'focus_y', 'from_focus_x', 'from_focus_y', 'reset', 'rotation', 'scale', 'scale_x', 'scale_y', 'x', 'x_from', 'x_move', 'x_seconds', 'x_smooth', 'x_start', 'y', 'y_from', 'y_move', 'y_seconds', 'y_smooth', 'y_start', 'zoom', 'zoom_end', 'zoom_from', 'zoom_seconds', 'zoom_smooth', 'zoom_start']
  },
  {
    index: 37,
    name: 'set_title_style',
    title: 'Title style',
    category: 'titles_captions',
    description: 'Changes a title clip\'s text, font, size, color, position, outline, shadow, rounded backdrop, 15 language presets, writing direction and 12 pro text animations, or queries presets / installed OS fonts (action=\'list_presets\' | \'list_animations\' | \'list_fonts\').',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['action', 'animation', 'animation_accent', 'animation_duration', 'animation_loop', 'background', 'bold', 'clip_id', 'color', 'font', 'outline', 'outline_color', 'outline_width', 'preset', 'query', 'secondary_text', 'shadow', 'shadow_blur', 'shadow_color', 'shadow_distance', 'shadow_opacity', 'size', 'text', 'writing_direction', 'x', 'y']
  },
  {
    index: 38,
    name: 'freeze_frame',
    title: 'Freeze frame',
    category: 'timeline',
    description: 'Splits a video clip at `at`, inserts a held freeze frame, and shifts downstream clips right.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['at', 'clip_id', 'seconds']
  },
  {
    index: 39,
    name: 'reverse_clip',
    title: 'Reverse',
    category: 'timeline',
    description: 'Toggles reverse playback on a clip and its linked sound.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id']
  },
  {
    index: 40,
    name: 'detach_audio',
    title: 'Detach audio',
    category: 'timeline',
    description: 'Unlinks a video clip from its linked audio clip.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id']
  },
  {
    index: 41,
    name: 'duplicate_clip',
    title: 'Duplicate clip',
    category: 'timeline',
    description: 'Copies a clip (and linked clip) to another timeline time.',
    readOnlyHint: false,
    requiredParams: ['clip_id'],
    paramNames: ['clip_id', 'start']
  },
  {
    index: 42,
    name: 'set_track',
    title: 'Set track',
    category: 'timeline',
    description: 'Updates a track\'s hidden, muted, solo, locked or gain_db settings.',
    readOnlyHint: false,
    requiredParams: ['track'],
    paramNames: ['duck_db', 'duck_under', 'gain_db', 'hidden', 'locked', 'muted', 'solo', 'track']
  },
  {
    index: 43,
    name: 'add_solid',
    title: 'Add solid',
    category: 'timeline',
    description: 'Adds a solid color clip (background, flash or color card).',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['color', 'duration', 'start', 'track']
  },
  {
    index: 44,
    name: 'set_solid_color',
    title: 'Solid color',
    category: 'timeline',
    description: 'Changes a solid clip\'s color.',
    readOnlyHint: false,
    requiredParams: ['clip_id', 'color'],
    paramNames: ['clip_id', 'color']
  },
  {
    index: 45,
    name: 'new_project',
    title: 'New project',
    category: 'project',
    description: 'Creates a fresh empty project (clears timeline, assets and history) with optional sequence resolution, fps, hdr and title.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['fps', 'hdr', 'height', 'title', 'width']
  },
  {
    index: 46,
    name: 'open_project',
    title: 'Open project',
    category: 'project',
    description: 'Loads an existing .room, .dcut, or .cutplay project file from disk into the live editor.',
    readOnlyHint: false,
    requiredParams: ['path'],
    paramNames: ['path']
  },
  {
    index: 47,
    name: 'load_demo_media',
    title: 'Load built-in demo media',
    category: 'media',
    description: 'Imports the built-in MiniMax H3 & H3-Image sample media pack (16:9/9:16/2:3/1:1 videos, images, green screen & 124 BPM music).',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: []
  },
  {
    index: 48,
    name: 'remove_media',
    title: 'Remove media',
    category: 'media',
    description: 'Removes assets from the media library (and optionally removes timeline clips referencing them).',
    readOnlyHint: false,
    requiredParams: ['asset_ids'],
    paramNames: ['asset_ids', 'remove_clips']
  },
  {
    index: 49,
    name: 'delete_track',
    title: 'Delete track',
    category: 'timeline',
    description: 'Deletes a video or audio track (V1..Vn, A1..An). Keeps at least one video track and one audio track.',
    readOnlyHint: false,
    requiredParams: ['track'],
    paramNames: ['force', 'track']
  },
  {
    index: 50,
    name: 'close_gaps',
    title: 'Close timeline gaps',
    category: 'timeline',
    description: 'Closes all empty black/silent gaps on a specific track or across all unlocked tracks.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['track']
  },
  {
    index: 51,
    name: 'get_histogram',
    title: 'Get luma histogram scope',
    category: 'color',
    description: 'Computes the 64-bin Rec.709 luma histogram and exposure percentiles (p5, p50, p95, clipped black/white %) at a timeline time.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['time']
  },
  {
    index: 52,
    name: 'measure_loudness',
    title: 'Measure BS.1770-4 loudness',
    category: 'audio',
    description: 'Measures integrated loudness (LUFS) and 4x oversampled True Peak (dBTP) of the current timeline mix via ITU-R BS.1770-4.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['range_only']
  },
  {
    index: 53,
    name: 'draft_session',
    title: 'Manage AI draft sandbox',
    category: 'timeline',
    description: 'Opens, inspects semantic diff, commits, discards or lists isolated Magic AI draft sandboxes for safe speculative edits.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'token']
  },
  {
    index: 54,
    name: 'set_ui_state',
    title: 'Control desktop UI state & OS actions',
    category: 'workspace',
    description: 'Controls the live DirectCut desktop workspace UI (clip selection, tool, theme, language, strip/snap/sticky, media filter, folder, modals, toast) and executes OS GUI actions (clipboard write, reveal file/folder in OS explorer, or native open/save picker dialogs in Desktop mode).',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['active_folder', 'active_tool', 'audio_scrub', 'auto_save', 'carry_overlays', 'clipboard_text', 'dialog', 'dialog_default_path', 'dialog_title', 'dry_run', 'fullscreen', 'hide_magic', 'language', 'magic_effort', 'magic_engine', 'media_filter', 'modal', 'open_os', 'reveal_path', 'scope_mode', 'search_query', 'selected_clip_id', 'show_guides', 'show_hidden_media', 'show_safe_zones', 'snap', 'sticky', 'strip_mode', 'theme', 'time_style', 'toast', 'tool']
  },
  {
    index: 55,
    name: 'get_workspace_state',
    title: 'Get full workspace & UI state',
    category: 'workspace',
    description: 'Returns hardware engine summary, project metadata, playhead/playback status, undo/redo history depth, active draft count and live desktop UI state.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: []
  },
  {
    index: 56,
    name: 'batch_edit',
    title: 'Atomic multi-step batch edit',
    category: 'timeline',
    description: 'Executes an ordered sequence of MCP tool calls atomically in one request. Automatically rolls back all project changes if any step fails (unless stop_on_error is false).',
    readOnlyHint: false,
    requiredParams: ['steps'],
    paramNames: ['steps', 'stop_on_error']
  },
  {
    index: 57,
    name: 'organize_media',
    title: 'Organize media folders, watchers & hidden items',
    category: 'media',
    description: 'Creates, renames, deletes, disk-syncs, or starts/stops real-time disk watchers for media folders, moves assets into/out of folders, and hides or unhides media assets in the library.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'all', 'asset_ids', 'disk_path', 'folder_id', 'folder_name']
  },
  {
    index: 58,
    name: 'remove_silences',
    title: 'Detect & ripple-cut silent pauses',
    category: 'audio',
    description: 'Pure local C++20 48kHz RMS silence/breath detector and ripple jump-cutter. Keeps linked video+audio pairs synced with paired linkIDs and skips locked tracks.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['clip_id', 'dry_run', 'min_silence_sec', 'padding_sec', 'threshold_db', 'track']
  },
  {
    index: 59,
    name: 'get_scopes',
    title: '3-in-1 video scopes (Histogram, Waveform & RGB Parade)',
    category: 'color',
    description: 'Computes 64-bin Luma Histogram, 128x64 Luma Waveform, 128x64 RGB Parade, exposure percentiles, per-channel clipping and color-cast diagnosis.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['include_grids', 'mode', 'time']
  },
  {
    index: 60,
    name: 'import_export_captions',
    title: 'Import or export SRT / WebVTT captions',
    category: 'titles_captions',
    description: 'Imports standard .srt/.vtt subtitle files (UTF-8 BOM supported) into project captions or exports current captions to .srt/.vtt with optional captionFixes.',
    readOnlyHint: false,
    requiredParams: ['action', 'path'],
    paramNames: ['action', 'apply_fixes', 'format', 'path', 'replace']
  },
  {
    index: 61,
    name: 'copy_attributes',
    title: 'Copy & paste clip attributes',
    category: 'timeline',
    description: 'Batch-copies color grade, effects, transform and/or audio attributes from one source clip onto multiple target clips (skipping locked tracks and incompatible clip kinds).',
    readOnlyHint: false,
    requiredParams: ['source_clip_id', 'target_clip_ids'],
    paramNames: ['attributes', 'source_clip_id', 'target_clip_ids']
  },
  {
    index: 62,
    name: 'project_health_check',
    title: 'AI project health check & safe auto-fix',
    category: 'project',
    description: 'Audits the project across 7 diagnostic categories (missing/unused media, timeline gaps, orphan/desynced links, muted tracks/clips, title safe area, loudness risk) and optionally runs safe auto-fixes.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['auto_fix', 'check_loudness', 'fix_codes', 'prune_unused_media']
  },
  {
    index: 63,
    name: 'relink_media',
    title: 'Relink missing or moved media files',
    category: 'media',
    description: 'Relinks a specific missing media asset to a new file path, or recursively scans a search directory to automatically relink all offline media assets by filename.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['asset_id', 'new_path', 'search_dir']
  },
  {
    index: 64,
    name: 'transcribe_media',
    title: 'Offline speech transcription & auto-captions',
    category: 'titles_captions',
    description: 'Runs offline speech-to-text transcription (disk cache, sidecar .srt/.vtt, local whisper.cpp CLI, or pure C++ VAD speech-segment fallback) and optionally writes aligned cues directly onto the project caption track.',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['apply_to_captions', 'asset_id', 'clip_id', 'dynamic_sync', 'force', 'language', 'max_chars_per_line', 'model_path', 'one_click_styled', 'preset', 'replace_existing', 'vad_fallback', 'whisper_bin']
  },
  {
    index: 65,
    name: 'case_library',
    title: 'Browse & load built-in community case templates',
    category: 'project',
    description: 'Lists the 5 built-in real-world community editing case templates or loads a complete multi-track case project (with optional MagicShow AI swarm playback animation).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'animate', 'case_id']
  },
  {
    index: 66,
    name: 'model_manager',
    title: 'Manage local AI models (sherpa-onnx, whisper.cpp & ONNX)',
    category: 'ai',
    description: 'Lists, checks status, downloads single models or multi-file bundles (including .tar.bz2 auto-extract, mirror & DIRECTCUT_MODEL_BASE_URL support and SHA-256 verification), registers local files/folders, activates, deletes local AI models, configures mirror or ONNX ExecutionProvider (auto/directml/cuda/cpu), or hot-switches the ONNX Runtime / sherpa-onnx C-API library paths.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'activate', 'copy', 'dll_path', 'dry_run', 'execution_provider', 'expected_sha256', 'mirror', 'model_id', 'open_os', 'path', 'remove_file']
  },
  {
    index: 67,
    name: 'magic_director',
    title: 'Magic Director fast-path, DAG & slot compiler',
    category: 'ai',
    description: 'Plans or executes offline Magic Fast-Path / Choreographer V2 multi-wave DAG edits, compiles structured LocalBrain intent slots deterministically, or reads/writes Magic engine configuration.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'base_url', 'effort', 'engine_mode', 'execute', 'model', 'playhead', 'prompt', 'selected_clip_id', 'slots']
  },
  {
    index: 68,
    name: 'manage_tabs',
    title: 'Manage project tabs & crash recovery',
    category: 'workspace',
    description: 'Lists, creates, switches, or closes multi-project tabs in the desktop workspace, and inspects or clears crash recovery snapshots.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'force', 'index', 'tab_id', 'title']
  },
  {
    index: 69,
    name: 'get_telemetry',
    title: 'Live audio meters, voice enhance & preview transport telemetry',
    category: 'workspace',
    description: 'Reads live master & per-track 32-slot audio meters, voice isolation progress, dual-slot GPU Staging Ring / OS SharedFrameRing / WebGL2-PBO transport metrics, or toggles 16F linear HDR preview.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'asset_id', 'hdr16f_preview', 'use_hdr16f_preview']
  },
  {
    index: 70,
    name: 'quick_timeline_ops',
    title: 'One-click timeline macros (even out audio, crop project, reverse copy, slip)',
    category: 'timeline',
    description: 'Executes high-level NLE timeline macros: BS.1770-4 loudness leveling across clips (expanding linked audio), cropping the entire project to [start, end], creating an independent reversed copy of a clip, or Slip editing (shifting source_start while preserving timeline start/duration and keeping linked audio synced).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'clip_id', 'clip_ids', 'delta', 'delta_sec', 'end', 'insert_at', 'slip_delta', 'start', 'target_lufs']
  },
  {
    index: 71,
    name: 'manage_shortcuts',
    title: 'Inspect, rebind & reset keyboard shortcuts',
    category: 'workspace',
    description: 'Lists all editor keyboard shortcut bindings, rebinds an action with automatic conflict resolution, or resets one or all bindings to factory defaults.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'action_id', 'all', 'shortcut']
  },
  {
    index: 72,
    name: 'app_updater',
    title: 'Application updater & FFmpeg LGPL about info',
    category: 'workspace',
    description: 'Queries updater state, safely triggers update checks, toggles auto-check preference, initiates download/install when packaged, or returns DirectCut version and FFmpeg LGPL compliance metadata.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'enabled']
  },
  {
    index: 73,
    name: 'script_edit',
    title: 'Frame-free timeline.md script editing (read / plan / apply)',
    category: 'titles_captions',
    description: 'Exports a frame-number-free timeline.md ([cN]/[sN]/[silence=Xs] with djb2 script_stamp & word fingerprints), validates and plans edits (rejecting stale stamps or LLM word tampering), and atomically applies edits across both Video and linked Audio tracks in one Undo step.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'cut_pad_sec', 'markdown', 'script_stamp']
  },
  {
    index: 74,
    name: 'transcript_edit',
    title: 'Word-level text-based editing, filler cleanup & silence compression',
    category: 'titles_captions',
    description: 'Lists timeline-mapped transcript words with speaker tags, deletes selected word_ids, cleans EN/ZH fillers (um/uh/er/like/you know/那个/就是/然后/呃/嗯), or compresses pauses (tight/natural/broadcast/custom), synchronously cutting both Video and linked Audio tracks in a single Undo step.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'clip_id', 'cut_pad_sec', 'dry_run', 'languages', 'max_pause_sec', 'min_pause_sec', 'mode', 'word_ids']
  },
  {
    index: 75,
    name: 'verify_export_qa',
    title: 'Single-pass exported video/audio QA verification & dual-review repair patches',
    category: 'export',
    description: 'Scans an exported video/audio file in a single native FFmpeg + BS.1770-4 pass for black frames, frozen frames, >4.2s stale static shots, overexposed highlight clipping, subtitle Y-position jumps, prolonged audio silence, true-peak clipping (> -0.3 dBTP), spec mismatches, and 5% edge-safe subtitle crowding, returning a 0..100 QA score, structured repair_patches for ?draft= second-pass fixing, and optional cut contact sheet.',
    readOnlyHint: true,
    requiredParams: ['path'],
    paramNames: ['cut_times', 'expected_fps', 'expected_height', 'expected_width', 'include_cut_contact_sheet', 'max_static_shot_sec', 'overexposure_luma_pct', 'path', 'subtitle_jump_ratio', 'target_lufs']
  },
  {
    index: 76,
    name: 'view_contact_sheet',
    title: 'Labeled multi-frame contact sheet & 36/108-frame dual-review boards',
    category: 'export',
    description: 'Renders single or paginated multi-frame review sheet JPEGs (up to 108 frames across 3x 6x6 boards via preset=\'review_108\') with crisp [1] 0.00s badge labels from the live timeline, a library asset, or an exported video file, optionally saving review_sheet_NN.jpg files to output_dir.',
    readOnlyHint: true,
    requiredParams: [],
    paramNames: ['asset_id', 'cols', 'count', 'end', 'frames_per_sheet', 'jpeg_quality', 'output_dir', 'path', 'preset', 'source', 'start', 'tile_width']
  },
  {
    index: 77,
    name: 'manage_versions',
    title: 'Named & automatic project version snapshots',
    category: 'project',
    description: 'Lists, saves, restores, or deletes project snapshots in the shared <cache>/Versions/<projectKey>/ store. Manual snapshots are never evicted; automatic milestones keep up to 30 SHA-256 deduplicated entries; restore auto-saves a pre-restore backup first (blocked inside Draft sandboxes).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'kind', 'name', 'project_key', 'version_id']
  },
  {
    index: 78,
    name: 'set_fx_stack',
    title: 'Manage 44 WGSL per-clip visual FX stack',
    category: 'effects',
    description: 'Lists all 44 built-in WGSL FX presets (blur, stylize, optics, film, keying, kinetic shake/impact, retro VHS/CRT) or gets, adds, updates, removes, reorders, or clears FX items on a visual clip.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'clip_id', 'enabled', 'from_index', 'fx_id', 'fx_ids', 'index', 'intensity', 'kind', 'params', 'to_index']
  },
  {
    index: 79,
    name: 'manage_keyframes',
    title: 'Cubic Bezier keyframes for clip, FX & mask properties (de Casteljau split)',
    category: 'effects',
    description: 'Reads, sets, removes, clears, or evaluates clip-local cubic Bezier keyframes across 9 clip properties (x, y, scale, scale_x, scale_y, rotation, opacity, volume, blur) plus dynamic fx:<fx_id>.<param> and mask:<mask_id>.<field> (x|y|width|height|rotation|feather|corners|erode) tracks.',
    readOnlyHint: false,
    requiredParams: ['action', 'clip_id'],
    paramNames: ['action', 'clip_id', 'easing', 'handle_in', 'handle_out', 'index', 'points', 'property', 'replace', 'time', 'times', 'tolerance', 'value']
  },
  {
    index: 80,
    name: 'apply_layout_and_reframe',
    title: 'FlexCrop, BackgroundFill, 8 named layouts, pixel-slot & Auto-Reframe',
    category: 'effects',
    description: 'Lists or applies 8 named multi-track layouts (split_2h, split_2v, pip_br/bl/tr/tl, grid_2x2, side_by_side_3), configures per-clip FlexCrop, computes exact canvas pixel slots (set_pixel_slot for rect/circle/rounded PiP), sets blurred/solid BackgroundFill, or computes Auto-Reframe keyframes.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'blur_radius', 'bottom', 'clip_id', 'clip_ids', 'color', 'corner_radius', 'dim', 'dry_run', 'ema_alpha', 'focus_y', 'height', 'layout', 'left', 'mode', 'reset', 'right', 'sample_step_sec', 'shape', 'target_aspect', 'time', 'top', 'width', 'x', 'y']
  },
  {
    index: 81,
    name: 'track_and_safe_zones',
    title: '18x32 face-avoiding safe zones & two-level pyramid NCC tracking',
    category: 'effects',
    description: 'Computes Top-3 largest empty safe zones on an 18x32 face+saliency occupancy grid, automatically repositions captions or titles to avoid faces, or runs two-level pyramid NCC object tracking (stride=4 coarse + stride=1 fine + parabolic sub-pixel fit) and binds keyframes.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'apply_keyframes', 'apply_to_clip_id', 'box_h', 'box_w', 'clip_id', 'dry_run', 'duration', 'extra_occupied', 'h', 'include_saliency_clutter', 'init_cx', 'init_cy', 'mode', 'start_offset', 'step_sec', 'time', 'w', 'x', 'y', 'zone_index']
  },
  {
    index: 82,
    name: 'multicam_edit',
    title: 'Multicam group, 3-tier sync & reversible live camera switching',
    category: 'timeline',
    description: 'Lists, creates, synchronizes (Timecode -> creation_time -> 4kHz/200Hz audio waveform NCC), atomically switches camera angles (preserving master audio by default and fully reversible with zero drift), or dissolves multicam groups.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'angle', 'angle_index', 'asset_ids', 'auto_sync', 'duration', 'group_id', 'keep_master_audio', 'name', 'place_on_timeline', 'start', 'sync_method', 'time', 'track']
  },
  {
    index: 83,
    name: 'ffmpeg_filter',
    title: 'Native FFmpeg libavfilter, libass & controlled CLI graphs',
    category: 'effects',
    description: 'Inspects linked FFmpeg 9.1 libavfilter/libass/CLI capabilities, lists built-in broadcast/cinema filter presets, binds per-clip or project-master FFmpeg video/audio filtergraphs, selects the subtitle burn-in engine (native vs ffmpeg_ass), or executes controlled local FFmpeg filter_complex graphs.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'af', 'audio_codec', 'bitrate_kbps', 'clear', 'clip_id', 'engine', 'extra_output_args', 'filter_complex', 'fps', 'inputs', 'maps', 'output_path', 'timeout_sec', 'vf', 'video_codec']
  },
  {
    index: 84,
    name: 'manage_shape',
    title: 'Add or style parametric vector Shape clips',
    category: 'effects',
    description: 'Lists all 8 built-in vector shapes (rounded_rect, rectangle, circle, ellipse, triangle, star, arrow, capsule), or adds/updates a parametric Shape clip with solid or linear gradient fill, stroke, and drop shadow.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'clip_id', 'corner_radius', 'duration', 'fade_in', 'fade_out', 'fill', 'fill_end', 'gradient', 'gradient_angle', 'height', 'inner_ratio', 'points', 'shadow', 'shadow_blur', 'shadow_color', 'shadow_distance', 'shadow_opacity', 'shape', 'start', 'stroke', 'stroke_color', 'stroke_width', 'track', 'width', 'x', 'y']
  },
  {
    index: 85,
    name: 'set_clip_motion',
    title: 'Set universal In, Out and Loop animations on visual clips',
    category: 'effects',
    description: 'Lists all 16 symmetric In/Out + 12 periodic Loop presets, or applies/clears In, Out, and Loop clip animations on any video, image, solid, title, or shape clip (pass clip_ids=[\'*\'] for all unlocked visual clips).',
    readOnlyHint: false,
    requiredParams: [],
    paramNames: ['action', 'clear', 'clip_id', 'clip_ids', 'in', 'loop', 'out']
  },
  {
    index: 86,
    name: 'manage_transition_clip',
    title: 'List, add or update independent transition clips',
    category: 'effects',
    description: 'Lists all transition clips and available presets (including open declarative dual-texture transition packages), or adds/updates an independent movable & trimmable transition clip across an edit cut or clip edge without disturbing underlying media (move/trim with move_clip/trim_clip/delete_clips).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'at_cut', 'clip_id', 'duration', 'intensity', 'kind', 'package_id', 'params', 'start', 'target_track', 'track']
  },
  {
    index: 87,
    name: 'sound_library',
    title: 'List, verify or insert built-in AI BGM & SFX audio assets',
    category: 'audio',
    description: 'Lists all 30 built-in CC0 offline AI BGM tracks & editing SFX (with duration, category & SHA-256), verifies asset integrity, or inserts any sound directly onto an unlocked audio track at start/playhead.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'category', 'duration', 'gain_db', 'query', 'sound_id', 'start', 'track']
  },
  {
    index: 88,
    name: 'merge_clips',
    title: 'Merge contiguous clips',
    category: 'timeline',
    description: 'Merges 2 or more contiguous same-track clips (same kind, asset, speed, direction, contiguous timeline & source timestamps) and paired contiguous linked audio slices into one clip, preserving fades and time-remapped keyframes.',
    readOnlyHint: false,
    requiredParams: ['clip_ids'],
    paramNames: ['clip_ids']
  },
  {
    index: 89,
    name: 'manage_timelines',
    title: 'Manage multiple timelines in a project',
    category: 'project',
    description: 'Lists, creates, duplicates, switches, renames or deletes independent timelines (sequences) within the current project.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'fps', 'height', 'name', 'switch_to', 'timeline_id', 'width']
  },
  {
    index: 90,
    name: 'manage_masks',
    title: 'Manage multi-shape SDF masks & ChromaKey V2',
    category: 'effects',
    description: 'Adds, updates, removes, clears, reorders, or lists up to 8 analytical SDF masks (rectangle, circle, linear, mirror, heart, star) with add/subtract/intersect booleans on a clip, or configures ChromaKey V2 (auto_pick, custom key_color, spill, clip_black, clip_white, shadows, restore, view_matte).',
    readOnlyHint: false,
    requiredParams: ['action', 'clip_id'],
    paramNames: ['action', 'chroma_key', 'clip_id', 'corners', 'enabled', 'erode', 'feather', 'height', 'keep_outside', 'mask_id', 'mode', 'ordered_ids', 'rotation', 'shadow', 'shape', 'width', 'x', 'y']
  },
  {
    index: 91,
    name: 'enhance_and_stabilize',
    title: 'Video stabilization (LK+RANSAC) & 2K frame enhancement',
    category: 'effects',
    description: 'Analyzes camera motion to build a .stab stabilization cache, configures stabilization smoothness/max_zoom/method, configures 2K resolution enhancement (ONNX realesr-general-x4v3 or C++20 fallback), queries status, or clears stabilization & enhancement on a clip.',
    readOnlyHint: false,
    requiredParams: ['action', 'clip_id'],
    paramNames: ['action', 'clip_id', 'enhance', 'stabilize']
  },
  {
    index: 92,
    name: 'separate_vocals',
    title: 'Dual-track vocal/accompaniment separation & stem export',
    category: 'audio',
    description: 'Configures independent vocal (0..200%) & accompaniment (0..200%) gain mix with vocals_only/remove_vocals/custom modes and selectable stem_engine (auto/spleeter ONNX/C++20 dsp), clears isolation, or exports 48kHz stereo vocals & background stem WAV files (optionally importing onto the timeline).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'amount', 'background_gain', 'clip_id', 'import_to_timeline', 'out_background_path', 'out_vocals_path', 'sep_mode', 'stem_engine', 'vocal_gain']
  },
  {
    index: 93,
    name: 'generate_speech',
    title: 'Local multilingual text-to-speech & Few-shot voice cloning',
    category: 'audio',
    description: 'Lists available local TTS voices (Kokoro / Chatterbox / Pocket-TTS ONNX / Windows SAPI5 / built-in formant fallback) or synthesizes 48kHz stereo WAV speech (with selectable engine and optional Few-shot voice cloning from a reference audio file) and places it onto an audio track.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'add_to_timeline', 'clone_ref_audio_path', 'engine', 'language', 'out_wav_path', 'pitch_semitones', 'speed', 'text', 'timeline_start', 'track_id', 'voice_id']
  },
  {
    index: 94,
    name: 'record_voiceover',
    title: 'Live voiceover recording, VU metering & 8 voice FX presets',
    category: 'audio',
    description: 'Lists audio input devices, controls real-time 48kHz stereo WAV voiceover recording (start/pause/resume/stop with auto-import to timeline & deterministic synthetic_test_mode), reads live VU meters, or applies one-click vocal clean & 8 voice FX presets on audio clips.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'add_to_timeline', 'clip_id', 'device_name', 'out_wav_path', 'synthetic_test_mode', 'timeline_start', 'track_id', 'voice_fx']
  },
  {
    index: 95,
    name: 'manage_proxies',
    title: 'Manage 1/4-res All-Intra media proxies for smooth 4K scrubbing',
    category: 'media',
    description: 'Enables/disables project proxy playback mode, inspects per-asset proxy status, builds 1/4-resolution All-Intra .proxy.mp4 files (sync or async), or purges cached proxy files.',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'asset_id', 'async', 'enabled']
  },
  {
    index: 96,
    name: 'interactive_matte',
    title: 'Interactive point-prompt AI matting (SlimSAM / Geodesic)',
    category: 'effects',
    description: 'Controls click-based interactive foreground/background point-prompt matting on a visual clip (SlimSAM ONNX neural decoder when installed, with instant C++20 geodesic color-affinity fallback), supporting positive/negative points, temporal point tracking (track_points), edge feather/erode, mask inversion, and status inspection.',
    readOnlyHint: false,
    requiredParams: ['action', 'clip_id'],
    paramNames: ['action', 'clip_id', 'enabled', 'engine', 'erode', 'feather', 'index', 'invert', 'point_tracks', 'points', 'positive', 'sample_step_sec', 'window_radius', 'x', 'y']
  },
  {
    index: 97,
    name: 'manage_fx_packages',
    title: 'Manage declarative WGSL & FFmpeg FX packages',
    category: 'effects',
    description: 'Discovers, inspects, reloads, applies onto clips, and runs deterministic fixture verification on open declarative WGSL visual & FFmpeg audio FX packages (resources/fx-packages/* and optional user extra_dir).',
    readOnlyHint: false,
    requiredParams: ['action'],
    paramNames: ['action', 'clip_id', 'extra_dir', 'intensity', 'package_id', 'params']
  }
] as const

export const MCP_SSOT_TOOL_NAMES: readonly McpToolName[] = MCP_SSOT_TOOLS.map((tool) => tool.name)

export const MCP_SSOT_TOOL_MAP: Readonly<Record<string, McpSsotToolMeta>> = Object.fromEntries(
  MCP_SSOT_TOOLS.map((tool) => [tool.name, tool])
)

export const MCP_SSOT_TOOLS_BY_CATEGORY: Readonly<Record<McpToolCategory, readonly McpSsotToolMeta[]>> = {
  project: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'project'),
  media: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'media'),
  timeline: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'timeline'),
  titles_captions: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'titles_captions'),
  color: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'color'),
  effects: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'effects'),
  audio: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'audio'),
  ai: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'ai'),
  export: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'export'),
  workspace: MCP_SSOT_TOOLS.filter((tool) => tool.category === 'workspace')
}

export function isMcpSsotToolName(name: string): name is McpToolName {
  return Object.prototype.hasOwnProperty.call(MCP_SSOT_TOOL_MAP, name)
}
