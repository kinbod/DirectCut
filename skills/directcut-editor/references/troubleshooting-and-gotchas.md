# DirectCut Troubleshooting & Field-Tested Gotchas

Real-world pitfalls uncovered across end-to-end 83-tool MCP validation runs and their deterministic fixes.

---

## 1. Path & Asset ID Mapping Failures
- **Symptom**: `add_clip` fails with `"asset not found"` right after `import_media`.
- **Fix**: Never pass raw Windows backslash paths directly into `add_clip`. Normalize paths (`lowercase`, forward slashes `/`), read `list_media()`, map `normalizedPath -> asset.id`, and pass `asset.id` (or exact `asset.name`) to `add_clip`. Batch `import_media` to `<= 25` files per call.

## 2. `add_clip` / `add_title` / `add_solid` Return Schemas
- **Symptom**: Script reads `res.id` or `res.added.id` on `add_clip` and gets `undefined`.
- **Fix**: The three creation tools return distinct JSON shapes:
  - `add_clip`: `{ added: [{ id, track, start, end, ... }] }` (`added` is an **array**)
  - `add_title`: `{ clip_id, added: { id, track, start, end }, clips: [...] }` (`added` is an **object**)
  - `add_solid`: `[{ id, track, start, end, ... }]` (top-level **array**)
  - `split_clip`: `{ left: [{ id, ... }], right: [{ id, ... }] }` (both `left` and `right` are **arrays** — use `DirectCutMcpClient.extractSplitIds(parsed).rightId`)
  - Always use `DirectCutMcpClient.extractClipId(parsed)` (from `scripts/check_directcut_mcp.mjs`) or:
    ```js
    const id = Array.isArray(res) ? res[0]?.id : Array.isArray(res?.added) ? res.added[0]?.id : (res?.clip_id ?? res?.added?.id ?? res?.id);
    ```

## 3. Exact-Boundary Guard on `set_transition`
- **Symptom**: `set_transition` rejects with a touching-clip error.
- **Fix**: `set_transition` blends from the **preceding clip** into `clip_id` on the **exact same track**. Both clips must satisfy `|prev.end - next.start| <= 1e-4` s (`<= 0.1 ms` gap/overlap) and each clip must be longer than `duration` (default `0.5` s). Call `close_gaps({ track: "V1" })` or place clip `N+1` cleanly at `prev.end`.
- Accepted transition IDs: `dissolve`, `dipToBlack`, `wipe`, `whipPanLeft`, `whipPanRight`, `anticipationZoom`, `impactShake`, `rackFocus`, `burnDissolve`, `pageCurl`, `glitchCut`, `flashWhite`, `zoomBlur`, `slideLeft`, `slideUp`, `irisCircle`, or `"none"` (`snake_case` variants also accepted).

## 4. Color Look Names (`set_grade.look`) vs. WGSL FX (`set_fx_stack`)
- **Symptom**: `set_grade` rejects `"film_grain"` or `"cinematic"`.
- **Fix**: Call `list_looks()` first! `set_grade.look` only accepts `"none"`, a `.cube` file path, or one of the **14 built-in look strings**. Per-clip visual shaders (`film_grain`, `halation`, `glitch`, `rgb_split`, `light_leak`, `vignette`, `gaussian_blur`, `mosaic`, `magnifier`, `luma_key`, `handheld_shake`, `tilt_shift`, `glow`, `duotone`, `fisheye`, `clarity`, `posterize`, `sharpen`) belong in **`set_fx_stack`**, not `set_grade` or `set_effects`.

## 5. `draft_session` State & Sandbox Guards
- **Symptom**: Calling `draft_session({ action: "create" })` fails, or `manage_versions({ action: "restore" })` is rejected inside a draft.
- **Fix**:
  - The valid action enum is **`"open"`**, `"diff"`, `"commit"`, `"discard"`, `"list"`.
  - When targeting an open draft over HTTP, append `?draft=<token>` to `/mcp` URL.
  - Snapshot restoration (`manage_versions(action: "restore")`) is intentionally blocked inside draft sandboxes—commit or discard the draft first.

## 6. Caption Wrapping, Atomic Replace, `libass` Burn-In & 9:16 Safe Zones
- **Symptom**: Long CJK/English subtitles clip near the bottom or horizontal edges in 9:16 exports, or old cues remain visible after a second `set_captions(edit: [...])` pass.
- **Fix**:
  - Keep `position` within `0.80..0.86` (`0.84` recommended) for bottom-center 9:16 layouts. For single-line Chinese/CJK subtitles on `1080×1920`, use `size: 40..44` and `<= 12` characters per cue.
  - `set_captions(edit: [...])` merges overrides by timestamp (`±0.05s`). When replacing all cues in a revision pass, pass **`clear_overrides: true`** (or call `set_captions({ remove: true })` before re-adding).
  - Prefer `subtitle_engine: "ffmpeg_ass"` on `export` (or `ffmpeg_filter({ action: "set_subtitle_engine", engine: "ffmpeg_ass" })`) for crisp vector outline rendering via FFmpeg `libass`.
  - Call `track_and_safe_zones({ action: "apply_caption_avoidance" })` to verify the `18x32` face+saliency grid keeps captions clear of speakers' faces.

## 7. `directcut-cli --mcp-serve` Exits Immediately with Code 0
- **Symptom**: Spawning `directcut-cli --mcp-serve --port 0` in automation exits immediately before printing `Headless MCP server listening`.
- **Fix**: `directcut-cli --mcp-serve` blocks on `std::getline(std::cin, line)` waiting for `"quit"` / `"exit"` or stdin EOF. Passing `stdio: ['ignore', ...]` causes immediate EOF and exit `0`. Always pass **`stdin: 'pipe'`** (keep write stream open until done, then send `"quit\n"`).

## 8. Multi-Instance UI Automation Collision
- **Symptom**: Automated test mutates a project open in the user's primary desktop window.
- **Fix**: Launch a separate isolated Desktop process with environment variables:
  - `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`
  - `DIRECTCUT_NO_QUIT_PROMPT=1`
  - `DIRECTCUT_MCP_PORT=<ephemeral_port>`
  - `--user-data-dir=<temp_dir>`
  Or run `directcut-cli --mcp-serve --port 0` for zero-window headless execution.

## 9. `manage_keyframes(scale)` Shrinks 9:16 Auto-Reframed Clips
- **Symptom**: Adding a `1.0 -> 1.08` zoom keyframe onto a 16:9 clip inside a 9:16 timeline suddenly shrinks it into a tiny letterboxed rectangle.
- **Fix**: `auto_reframe` scales 16:9→9:16 clips up to `~3.1605` to cover the canvas. Always read `clip.transform.scale` from `get_project` first and keyframe relative to that baseline (e.g., `3.1605 -> 3.48`).

## 10. Skill Performance Optimization Checklist
- **Symptom**: Automated editing + Dual-Review takes too long due to dozens of serial RPC calls, repeated subprocess cold starts, or full-clip AI matting.
- **Fix**:
  1. Combine independent polish mutations into a single `batch_edit` (`client.batch([...])`, up to 64 steps).
  2. Reuse one `DirectCutMcpClient` session across editing and Dual-Review by importing `runDualReview(client, opts)` from `scripts/dual_review_runner.mjs` (or `connectDirectCut()`).
  3. Split out only the title-overlapped sub-clip before enabling `portrait_matte` (`onnx-modnet-portrait`) so unoverlapped frames skip ONNX inference.
  4. Use `sample_step_sec: 0.75..1.0` for `auto_reframe` on steady shots and `set_grade({ clip_ids: ["*"] })` for global looks.
