# DirectCut Dual-Review QA SOP (Quantitative + Visual Loop)

Blind single-pass editing frequently misses subtle pacing or optical flaws: static shots dragging past `4.2s`, blown specular highlights, jumping subtitle Y baselines, or abrupt cuts. Use DirectCut's **Dual-Review Loop** to catch and deterministically patch every export inside an isolated sandbox.

---

## 1. Architecture

```text
[1. Export Draft Cut]          export(wait: true) -> draft_cut_v1.mp4
        │
        ▼
[2. Quantitative Audit]        verify_export_qa(path, expected_width, expected_height, expected_fps, target_lufs)
        │                      └─ Returns score (0..100), issues[], metrics{}, structured repair_patches[]
        ▼
[3. High-Density Boards]       view_contact_sheet(source: "file", preset: "review_36" | "review_108", output_dir)
        │                      └─ Writes review_sheet_01.jpg..NN.jpg (6x6 grid tiles with [1] 0.00s badges)
        ▼
[4. Independent Review]        Inspect contact sheets visually + cross-reference repair_patches[]
        │
        ▼
[5. Sandbox Patch & Re-Export] draft_session(open) -> apply repair_patches via batch_edit -> commit -> re-export -> verify score=100
```

---

## 2. `verify_export_qa` Thresholds & `repair_patches[]`

| Metric / Parameter | Default Threshold | Triggered Issue Code | Default `suggested_tool` & Fix Strategy |
| :--- | :--- | :--- | :--- |
| `max_static_shot_sec` | `4.2` sec (`mad < 6.5 && luma_delta < 10.0`, excluding >=80% overlapping freeze frames) | `STATIC_SHOT_TOO_LONG` | `set_transform` (Ken Burns `scale`/`zoom: "inOut"`) or insert B-roll / cut |
| `overexposure_luma_pct` | `12.0` % (`luma >= 245` pixels in frame) | `OVEREXPOSED_FRAMES` | `set_grade` (`highlights_level` / `exposure` pull-down) |
| `subtitle_jump_ratio` | `0.06` normalized Y jump on non-cut frames (`mad < 22.0`) | `SUBTITLE_Y_JUMP` | `set_captions` (lock consistent `position` & `anchor`, e.g., `0.84` / `bottom_center`) |
| Black frame scan | Automatic | `BLACK_FRAMES` | `close_gaps` (`track: "V1"`) or trim black head/tail |
| Freeze frame scan | Automatic | `FREEZE_FRAMES` | `trim_clip` (trim frozen tail or split and drop held hold) |
| Audio true-peak / loudness | `> -0.3 dBTP` / `|dev| > 2.0 LU` | `AUDIO_CLIPPING` / `LOUDNESS_DEVIATION` | `set_audio` / `export(loudness: -14.0, mastering_engine: "ffmpeg_avfilter")` |
| Prolonged audio silence | Automatic | `AUDIO_SILENCE` | `remove_silences` (`threshold_db: -38.0, min_silence_sec: 0.5`) |
| 5% edge subtitle safe area | Automatic | `SUBTITLE_EDGE_CROWDING` | `set_captions` (`position <= 0.88`, `size` slightly smaller) |

> **Disable Any Check Per-Genre**: Pass `<= 0` for `max_static_shot_sec`, `overexposure_luma_pct`, or `subtitle_jump_ratio` (for example, set `max_static_shot_sec: 10.0` or `0` on screen-recorded slide tutorials where static slides are intentional).

---

## 3. Recommended `view_contact_sheet` Presets

- **Short edits (`15s–60s`)**: `preset: "review_36"` -> 1 page (`6×6`, `tile_width: 240`, 36 frames).
- **Longer edits (`> 60s`)**: `preset: "review_108"` -> 3 paginated sheets (`review_sheet_01.jpg` to `review_sheet_03.jpg`, `6×6` each = 108 frames).
- **Cut boundary inspection**: Pass `cut_times: [t1, t2, ...]` and `include_cut_contact_sheet: true` to `verify_export_qa` to generate a 2-column before/after frame pair image at every edit boundary.

---

## 4. Clean Output Hygiene & Sandbox Patching

1. **Always use a fresh round directory** (`round_01/`, `round_02/`) when writing `review_sheet_*.jpg` to `output_dir`, so stale `review_sheet_02.jpg` files from an earlier `review_108` pass do not linger when switching to `review_36`.
2. **Apply patches atomically inside `?draft=`**:
   ```json
   { "tool": "draft_session", "arguments": { "action": "open" } }
   ```
   Execute targeted `set_transform`, `set_grade`, `set_captions`, `trim_clip`, or `batch_edit` fixes inside `?draft=<token>`, preview with `view_contact_sheet({ source: "timeline", preset: "review_36" })`, then run:
   ```json
   { "tool": "draft_session", "arguments": { "action": "commit", "token": "<token>" } }
   ```
3. **One-Command Headless QA Script**: Run `node scripts/dual_review_runner.mjs` (included in this skill) to generate both `qa_report.json` and `review_sheet_*.jpg` in one invocation.
