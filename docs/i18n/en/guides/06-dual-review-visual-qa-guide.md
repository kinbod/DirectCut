> **Languages**: **English** · [简体中文](../../../培训/06-DirectCut-双工视觉二审闭环实战指南.md) · [日本語](../../ja/guides/06-dual-review-visual-qa-guide.md) · [한국어](../../ko/guides/06-dual-review-visual-qa-guide.md)

# DirectCut Dual-Review Visual QA Closed-Loop Practical Guide (`v1.1.0+`)

> **Author**: Zhiwei Fang (DirectCut Project)  
> **Applicable Tools**: `#75 verify_export_qa` · `#76 view_contact_sheet` · `#41 draft_session` · `#44 batch_edit`

In AI automated editing workflows, the director agent handling the rough cut often focuses solely on "whether clips are placed on tracks and dialogue flows continuously," easily leaving behind issues where the edit "looks finished yet feels amateurish"—such as **a single camera angle lingering past 4.2 seconds (sluggish pacing)**, **localized highlight clipping/blowout**, or **bottom captions jumping vertically between frames**.

DirectCut builds a **Dual-Review Loop** centered on **"Quantitative Machine Diagnostics + High-Density Contact-Sheet Visual Second Review + `?draft=` Sandbox Targeted Repair"**, separating the roles of the "rough-cut production model" and the "independent visual review model" so they collaborate based on objective telemetry to polish the final cut.

---

## 1. Closed-Loop Architecture Overview

```text
Rough-Cut Director Exports Draft Cut (export)
   │
   ▼
[Quantitative Machine QA] #75 verify_export_qa (Single-Pass FFmpeg + BS.1770-4)
   ├─ Black frames / Freeze frames / >4.2s static shots / Overexposure / Subtitle Y jumps / Silence / Clipping
   └─ Auto-generates structured repair_patches[] (with time, suggested_tool, arguments_hint)
   │
   ▼
[High-Density Contact Sheet] #76 view_contact_sheet (review_36 / review_108)
   └─ Supports source="file" direct video scan, paginated 6×6 onto disk as review_sheet_01.jpg..NN.jpg
   │
   ▼
[Independent Visual Review] External vision model / human reviewer inspects 36/108-frame sheets + repair_patches
   │
   ▼
[Sandbox Targeted Repair] #41 draft_session(create) → #44 batch_edit / set_grade / set_transform / set_captions
   └─ Commit once verified, or discard to roll back → Re-export & re-verify to sign off
```

---

## 2. Deep Dive into the Two Core Upgraded Tools

### 2.1 `#76 view_contact_sheet`: 36 / 108-Frame Paginated Review Sheets & Direct File Scanning

The upgraded `view_contact_sheet` can both return Base64 JPEGs directly inside the MCP response for multimodal models to inspect immediately, and persist paginated contact sheets to `output_dir` for human or batch review.

| Parameter | Type / Options | Default | Description |
| :--- | :--- | :--- | :--- |
| `source` | `"timeline"` \| `"asset"` \| `"file"` | `"timeline"` | Added `"file"` mode to scan any MP4/MOV deliverable directly without creating a project |
| `path` | `string` | `""` | Required when `source="file"`; absolute path to the exported video |
| `preset` | `"custom"` \| `"review_36"` \| `"review_108"` | `"custom"` | `review_36` defaults to `36` frames (1 sheet of 6×6); `review_108` defaults to `108` frames (3 sheets of 6×6) |
| `count` | `integer (1..108)` | `6` (`review_36`=36, `review_108`=108) | Total number of evenly sampled frames across the video or range |
| `cols` | `integer (1..8)` | `3` (`6` in preset modes) | Number of columns per sheet |
| `frames_per_sheet` | `integer (1..36)` | `36` | Maximum tiles per sheet; automatically paginates when `count > frames_per_sheet` |
| `tile_width` | `integer (120..640)` | `320` (`240` in preset modes) | Width of each thumbnail tile (automatically even-aligned) |
| `jpeg_quality` | `integer (2..15)` | `5` | FFmpeg MJPEG quality scale; smaller numbers yield sharper image quality |
| `output_dir` | `string` | `""` | Optional disk directory; writes `review_sheet_01.jpg`..`review_sheet_NN.jpg` and returns paths in `sheets[].path` |

**Key JSON Return Fields**:
- `sheet_count`: Total number of paginated sheets (e.g., `review_108` returns `3`)
- `sheets[]`: Per-sheet metadata array containing `sheet_index`, `width`, `height`, `cols`, `rows`, `frame_start`, `frame_end`, `count`, `bytes`, and optional `path`
- `tiles[]`: Each tile's sample index, sheet index, corner `label` (e.g., `[1] 0.00s`), and exact timestamp `time`

### 2.2 `#75 verify_export_qa`: Static Shots / Overexposure / Subtitle Y Jumps & `repair_patches`

Building upon single-pass FFmpeg + BS.1770-4 decode scanning (black frames, freeze frames, silence, true-peak clipping `> -0.3 dBTP`, loudness deviation, container spec mismatches, and 5% edge safe-zone text clipping), `verify_export_qa` introduces three new visual rhythm and optical QA metrics—each independently disableable by passing `<= 0`:

| New Parameter | Default | Detection Target & Output Metrics | Alert `code` |
| :--- | :--- | :--- | :--- |
| `max_static_shot_sec` | `4.2` (s) | Extremely low motion (`mad < 6.5 && luma_delta < 10.0`) exceeding threshold; automatically excludes hard freezes already flagged as `freeze_segments` (`>= 80%` overlap), outputting `metrics.static_shot_segments` | `STATIC_SHOT_TOO_LONG` |
| `overexposure_luma_pct` | `12.0` (`%`) | Percentage of pixels with `luma >= 245` in a single frame exceeding threshold; outputs `metrics.overexposed_frames`, `metrics.peak_overexposure_pct`, and `metrics.overexposed_segments` | `OVEREXPOSED_FRAMES` |
| `subtitle_jump_ratio` | `0.06` | Normalized vertical position jump of bottom captions between non-cut frames (`mad < 22.0`) exceeding threshold; outputs `metrics.subtitle_y_jumps[]` (`time`, `prev_y_norm`, `cur_y_norm`, `delta_y_norm`, `delta_px`) | `SUBTITLE_Y_JUMP` |

Additionally, a **`repair_patches[]`** array is added at the root of the response, automatically mapping each `issues[]` entry to a standardized remediation hint:

| `issue_code` | Default `suggested_tool` | Typical `arguments_hint` |
| :--- | :--- | :--- |
| `STATIC_SHOT_TOO_LONG` | `set_transform` | `{ "time": ..., "scale": 1.12, "move": "inOut", "note": "Insert cut/B-roll or Ken Burns punch-in" }` |
| `OVEREXPOSED_FRAMES` | `set_grade` | `{ "time": ..., "highlights": -0.25, "exposure": -0.20 }` |
| `SUBTITLE_Y_JUMP` | `set_captions` | `{ "position": 0.84, "anchor": "bottom_center", "note": "Normalize caption vertical anchor/position" }` |
| `BLACK_FRAMES` | `close_gaps` | `{ "track": "V1", "at": ... }` |
| `FREEZE_FRAMES` | `trim_clip` | `{ "at": ..., "note": "Trim held/frozen tail or insert B-roll" }` |
| `AUDIO_CLIPPING` / `LOUDNESS_DEVIATION` | `set_audio` | `{ "target_lufs": -14.0, "true_peak_ceiling_db": -1.3 }` |
| `AUDIO_SILENCE` | `remove_silences` | `{ "threshold_db": -38.0, "min_silence_sec": 0.5 }` |

---

## 3. Five-Step Standard Practical SOP (with MCP Call Examples)

### Step 1: Export Draft Cut for Review
First run `export` to generate a rough-cut deliverable (fast `mp4` / `h264_nvenc` recommended) and record the absolute output path (e.g., `E:/renders/draft_cut_v1.mp4`).

### Step 2: Run Single-Pass Quantitative QA
```json
{
  "tool": "verify_export_qa",
  "arguments": {
    "path": "E:/renders/draft_cut_v1.mp4",
    "expected_width": 1920,
    "expected_height": 1080,
    "expected_fps": 60,
    "target_lufs": -14.0,
    "max_static_shot_sec": 4.2,
    "overexposure_luma_pct": 12.0,
    "subtitle_jump_ratio": 0.06
  }
}
```
> Even if `passed === true` and `score === 100` are returned, still complete Step 3 for global visual semantic verification (to catch cases where "metrics pass while framing or story continuity falters").

### Step 3: Generate 36-Frame or 108-Frame High-Density Contact Sheets
- For short videos (15–60s), `review_36` (1 `6×6` sheet) is recommended:
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_36",
    "output_dir": "E:/renders/review_boards"
  }
}
```
- For long videos (>60s), `review_108` (3 `6×6` sheets paginated automatically to `review_sheet_01.jpg` ~ `review_sheet_03.jpg`) is recommended:
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_108",
    "output_dir": "E:/renders/review_boards"
  }
}
```

### Step 4: Independent Second-Review Model Inspection & Targeted Fixes in `?draft=` Sandbox
1. Hand both `review_sheet_*.jpg` and `repair_patches[]` to an independent vision review model or human reviewer to pinpoint exact timestamps `time` and target clips requiring adjustment.
2. Create an isolated draft sandbox first to avoid polluting the main timeline project:
```json
{
  "tool": "draft_session",
  "arguments": { "action": "create", "label": "dual-review-fix" }
}
```
3. Following `suggested_tool` and `arguments_hint` in `repair_patches`, apply targeted fixes to the corresponding clips (e.g., adding subtle push-in to static shots longer than 4.2s, pulling down highlights/exposure on blown-out shots, normalizing subtitle `position=0.84`). Use `batch_edit` to submit multiple atomic edits in one batch.
4. Confirm fixes inside the sandbox using `view_contact_sheet(source="timeline", preset="review_36")`, then commit the sandbox back to the main project:
```json
{
  "tool": "draft_session",
  "arguments": { "action": "commit" }
}
```

### Step 5: Re-Export & Second Verification Sign-Off
Run the final `export` (e.g., `E:/renders/final_cut_v2.mp4`), then invoke `verify_export_qa` again to confirm zero remaining anomalies and `score == 100`, closing the loop.

---

## 4. Common Scenario Threshold Tuning & Pitfalls

1. **Screen-Recording Tutorials / Slide Presentations**: Static UI holds longer than 4.2s are normal; relax `max_static_shot_sec` to `10.0` or set it to `0` to disable that check and prevent noisy `STATIC_SHOT_TOO_LONG` penalties.
2. **High-Concept Flash-White Transitions / Ultra-Bright Tech Backdrops**: If intros or transitions intentionally feature brief large bright flashes, raise `overexposure_luma_pct` to `25.0` or `0` (disabled), or visually verify only the main-shot segments against the contact sheets.
3. **False Subtitle Position Jumps Across Cuts**: When caption styles change across a shot cut, internal `mad < 22.0` filtering already ignores hard cuts; if a gradual cross-dissolve still triggers a false alarm, inspect the adjacent tiles at `time` via `view_contact_sheet` before deciding whether to unify `set_captions`.
4. **Cleaning Stale Files in `output_dir`**: `view_contact_sheet` overwrites `review_sheet_01.jpg..NN.jpg` in place. If you previously ran `review_108` (3 sheets) and later run `review_36` (1 sheet) into the same folder, create a fresh subfolder per review round (e.g., `round_01/`, `round_02/`) so leftover `02`/`03` sheets do not cause confusion.
