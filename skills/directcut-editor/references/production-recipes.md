# DirectCut Production Recipes

Ready-to-adapt MCP JSON tool call sequences for common real-world workflows. Execute sequences inside a `draft_session({ action: "open" })` sandbox or via `batch_edit`.

---

## Recipe 1: Vertical 9:16 Talking-Head / Short-Drama Cut with Pro Text Animation & Safe Captions

1. **Create vertical 1080×1920 60fps project & import media**:
```json
{ "tool": "new_project", "arguments": { "title": "Short_9x16", "width": 1080, "height": 1920, "fps": 60, "hdr": false } }
```
```json
{ "tool": "import_media", "arguments": { "paths": ["/path/to/host_take1.mp4", "/path/to/broll_product.mp4", "/path/to/bgm.mp3"] } }
```
2. **Inspect before cutting (`look_at_media` + `transcribe_media`)**:
```json
{ "tool": "look_at_media", "arguments": { "asset_id": "host_take1.mp4", "frames": 6 } }
```
```json
{ "tool": "transcribe_media", "arguments": { "asset_id": "host_take1.mp4", "language": "auto", "vad_fallback": true, "apply_to_captions": true } }
```
3. **Place clip & auto-strip silences + filler words**:
```json
{ "tool": "add_clip", "arguments": { "asset_id": "host_take1.mp4", "track": "V1", "start": 0.0 } }
```
```json
{ "tool": "remove_silences", "arguments": { "track": "V1", "threshold_db": -36.0, "min_silence_sec": 0.45, "padding_sec": 0.08 } }
```
4. **Reframe 16:9 clips cleanly to 9:16 + avoid faces on captions**:
```json
{ "tool": "apply_layout_and_reframe", "arguments": { "action": "auto_reframe", "clip_id": "<clip_id>", "target_aspect": 0.5625, "ema_alpha": 0.30 } }
```
```json
{ "tool": "track_and_safe_zones", "arguments": { "action": "apply_caption_avoidance", "time": 1.0 } }
```
5. **Add an animated opening hook title + cinema-clean captions**:
```json
{
  "tool": "add_title",
  "arguments": {
    "text": "ZERO MONTHLY FEES",
    "start": 0.2,
    "duration": 2.4,
    "size": 76,
    "x": 0.5,
    "y": 0.22,
    "color": "#FFFFFF",
    "bold": true,
    "animation": "mask_reveal",
    "animation_duration": 0.75
  }
}
```
```json
{
  "tool": "set_captions",
  "arguments": {
    "preset": "cinema_clean",
    "motion": "word_pop",
    "size": 58,
    "position": 0.84,
    "anchor": "bottom_center",
    "highlight": true,
    "highlight_color": "#FFDC2E"
  }
}
```
6. **Master audio with `-14 LUFS`, verify scopes, and export**:
```json
{ "tool": "quick_timeline_ops", "arguments": { "action": "even_out_audio", "target_lufs": -14.0 } }
```
```json
{ "tool": "export", "arguments": { "name": "short_final", "format": "mp4", "shape": "vertical", "height": 1920, "codec": "h264", "quality": "high", "loudness": -14.0, "mastering_engine": "ffmpeg_avfilter", "subtitle_engine": "ffmpeg_ass", "wait": true } }
```

---

## Recipe 2: Green-Screen-Free AI Portrait Matte & "Text Behind Person" Sandwich

Achieve depth-layered large titles tucked cleanly behind a live speaker without chroma key:

1. **Place the speaker clip on `V1` and a background replacement (optional) on `V1` beneath speaker on `V2`**.
2. **If keeping the original background (`text_behind`)**:
   - Place the speaker clip on **`V1`**.
   - Add a large hero title on **`V2`** (`add_title`, e.g., `size: 160`, `y: 0.42`, `animation: "tracking_expand"`).
   - Enable `portrait_matte` in `text_behind` mode on the speaker clip:
```json
{
  "tool": "set_effects",
  "arguments": {
    "clip_id": "<speaker_v1_clip_id>",
    "portrait_matte": {
      "on": true,
      "mode": "text_behind",
      "threshold": 52,
      "feather": 18,
      "erode": 0
    }
  }
}
```
3. **If swapping the background completely (`cutout`)**:
   - Put the new background video/image on `V1` and the speaker clip on `V2` with `portrait_matte: { on: true, mode: "cutout", threshold: 52, feather: 20, erode: -2 }`.
   - Use `model_manager` (`modnet_photographic_portrait`) if not yet downloaded; otherwise DirectCut automatically uses its zero-dependency C++20 guided-filter fallback.
4. **Verify**: Inspect boundary edges at mid-speech via `get_frame({ time: 1.5 })`.

---

## Recipe 3: Exact Pixel-Slot Dual-Screen / Circular Webcam PiP + 3-Tier Multicam Sync

1. **Create & auto-sync a multicam group (Timecode -> `creation_time` -> 4kHz/200Hz audio NCC)**:
```json
{
  "tool": "multicam_edit",
  "arguments": {
    "action": "create_group",
    "name": "Podcast_2Cam",
    "asset_ids": ["cam_wide.mp4", "cam_closeup.mp4"],
    "sync_method": "auto",
    "auto_sync": true,
    "place_on_timeline": true,
    "track": "V1",
    "start": 0.0
  }
}
```
2. **Cut between camera angles reversibly while keeping master audio locked**:
```json
{ "tool": "multicam_edit", "arguments": { "action": "switch_cam", "group_id": "Podcast_2Cam", "angle_index": 1, "time": 8.5, "keep_master_audio": true } }
```
3. **Overlay a circular presenter cam in an exact canvas pixel slot (`320x320` top-right margin)**:
```json
{
  "tool": "apply_layout_and_reframe",
  "arguments": {
    "action": "set_pixel_slot",
    "clip_id": "<webcam_v2_clip_id>",
    "x": 1540,
    "y": 60,
    "width": 320,
    "height": 320,
    "shape": "circle",
    "focus_y": 0.30
  }
}
```

---

## Recipe 4: Hybrid Code-Rendered Plate + DirectCut Film Look, WGSL FX Stack & Controlled FFmpeg Filter

Combine animated upstream plates (e.g., 3D explainer clips or motion graphics) with live clips in DirectCut:

1. **Apply subtle film look + WGSL halation/grain**:
```json
{ "tool": "list_looks", "arguments": {} }
```
```json
{ "tool": "set_grade", "arguments": { "clip_ids": ["*"], "look": "Portra 400", "look_intensity": 0.55, "contrast": 6 } }
```
```json
{ "tool": "set_fx_stack", "arguments": { "action": "add", "clip_id": "<hero_clip_id>", "kind": "halation", "intensity": 0.35 } }
```
2. **Smooth 9-property keyframed motion (`scale` punch-in with cubic Bezier)**:
```json
{
  "tool": "manage_keyframes",
  "arguments": {
    "action": "set",
    "clip_id": "<hero_clip_id>",
    "property": "scale",
    "replace": true,
    "points": [
      { "time": 0.0, "value": 1.0, "easing": "ease_out", "handle_out": [0.25, 0.9] },
      { "time": 3.5, "value": 1.08, "easing": "ease_in_out", "handle_in": [0.7, 0.1] }
    ]
  }
}
```
3. **Optional FFmpeg `libavfilter` per-clip sharpen/denoise + Dual-Review QA export**:
```json
{ "tool": "ffmpeg_filter", "arguments": { "action": "set_clip_filter", "clip_id": "<hero_clip_id>", "vf": "unsharp=5:5:0.45:5:5:0.0" } }
```
```json
{ "tool": "save_project", "arguments": { "path": "/path/to/master_edit.dcut" } }
```
```json
{ "tool": "export", "arguments": { "output_path": "/path/to/master_cut.mp4", "codec": "h264", "quality": "high", "loudness": -14.0, "mastering_engine": "ffmpeg_avfilter", "subtitle_engine": "ffmpeg_ass", "wait": true } }
```
Then run Dual-Review QA (`verify_export_qa` + `view_contact_sheet` — see [dual-review-sop.md](dual-review-sop.md)).
