> **Languages**: **English** · [简体中文](../../../培训/05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md) · [日本語](../../ja/guides/05-portrait-matte-text-behind-guide.md) · [한국어](../../ko/guides/05-portrait-matte-text-behind-guide.md)

# 05 · DirectCut Matte-Free AI Portrait Matting & One-Click "Text Behind Person" Practical Casebook

> Applicable Version: DirectCut `v1.0.0+` (Commit `001a97c` and above) · Underlying Engines: `MODNet Portrait Matting (ONNX, Apache-2.0)` + Pure C++20 Fast Guided Filter Offline Fallback + `wgpu-native` WGSL Sandwich Compositor

![DirectCut Matte-Free AI Portrait Matting and One-Click Text Behind Person Four-Panel Showcase](../../../assets/portrait-matte-showcase.jpg)

---

## 1. Feature Overview & Dual-Engine Architecture

In traditional editing software, placing massive titles "behind a person" typically requires green-screen shooting plus manually duplicating a foreground layer with an alpha mask—and any adjustment to title timing or `Auto-Reframe` vertical reflow easily breaks alignment. DirectCut natively integrates **AI Portrait Matting (`portrait_matte`)**:

1. **Two Out-of-the-Box Modes**:
   - **Pure Cutout Background Replacement (`mode: "cutout"`)**: Automatically removes complex natural backgrounds so the portrait composites cleanly onto lower tracks (coastal live-action plates, studios, solid/blurred backgrounds, etc.).
   - **One-Click "Text Behind Person" (`mode: "text_behind"`)**: **No manual portrait track duplication required**. Simply enable `text_behind` on a single video/image clip, and the renderer automatically builds a four-layer physical sandwich structure on the same frame:
     ```text
     [Layer 4 Top]        CaptionTrack Speech Subtitles (always stays on the topmost layer so dialogue captions are never occluded by the person)
     [Layer 3 Foreground] AI-extracted Portrait Foreground Matte Layer (automatically strips background shadows and matte boxes)
     [Layer 2 Midground]  Large Titles / 12 Professional Text Animations placed on upper video tracks
     [Layer 1 Base]       Original Live-Action Background Frame
     ```
     When no overlapping `Text` clip exists above that clip, the engine automatically bypasses matting for zero-overhead pass-through rendering.
2. **Dual-Tier Inference Strategy (Apache-2.0 Compliant, Zero Weights Bundled)**:
   - **Primary Neural Network Mode (`modnet_onnx`)**: Supports on-demand in-app download of the 9th built-in open-source model **`onnx-modnet-portrait`** (`MODNet Portrait Matting ONNX`, `25,888,640 B ≈ 24.7 MB`, `Apache-2.0` license), running via local `ONNX Runtime (C API v28)` inference for artifact-free matting around fine hair strands and complex backlit daylight scenes.
   - **Zero-Dependency Offline Fallback (`builtin_portrait_cv`)**: Automatically switches to a pure C++20 implementation when no model is downloaded or when offline (edge background sampling + BT.601 YCbCr skin likelihood + elliptical center prior + Fast Guided Filter), suitable for quick previews against solid or high-contrast backgrounds.
3. **64-Slot LRU Frame-Level Cache**: Repeat accesses to static or duplicate frames with matching content fingerprints and matting parameters hit the cache directly (1080p `get_frame` measured drop from `117–276 ms` down to `15–21 ms`); switching models atomically invalidates stale cache entries.

---

## 2. Preparation: On-Demand Download of the `MODNet` Model (Recommended, Only 25MB)

> **Open-Source Compliance Notice**: The DirectCut installer itself bundles no AI model weights. `onnx-modnet-portrait` is downloaded locally on demand by the user to `%LOCALAPPDATA%\DirectCut\Models\`, independently governed by the upstream `Apache-2.0` license.

- **Desktop App**: Open top-right **Settings → Models**, locate **"MODNet Portrait Matting (`onnx-modnet-portrait`)"**, and click **Download & Activate** (users in Mainland China can switch to the `hf-mirror` mirror).
- **AI Agent / MCP One-Click Download & Activate**:
  ```json
  {
    "name": "model_manager",
    "arguments": {
      "action": "download",
      "model_id": "onnx-modnet-portrait",
      "activate": true
    }
  }
  ```

---

## 3. Desktop 4-Step Walkthrough (Using Real 2K Daylight Studio Footage)

### Scenario A: One-Click "Text Behind Person" + 12 Text Animations + Top-Layer Captions

1. **Import & Lay Down Base Footage**: Place the matte-free natural-daylight live portrait onto track `V1` (`0.0s–4.0s`).
2. **Enable "Text Behind Person"**: Select the `V1` portrait clip, open the right-side **Effects Inspector → AI Portrait Matte**:
   - Toggle it ON and set Mode to **Text Behind Person**;
   - Recommended defaults: `Threshold = 50`, `Feather = 8`, `Erode = 0`.
3. **Overlay Large Background Title & Animation**: Add a large title `"DIRECTCUT"` on track `V2` over the same time span (recommended size `220–260`, high-contrast color such as `#FFD61F`, vertical position `y = 0.44` so the characters pass cleanly behind the shoulders and both ears), and optionally apply any of the **12 Text Animations** (such as `blur_reveal`) so the text emerges smoothly from behind the person.
4. **Add Speech / Talking-Head Subtitles**: Import `.srt` on the top caption track or run Speech-to-Captions; because `CaptionTrack` strictly composites above the portrait foreground layer, bottom dialogue captions remain crisp in front and are never blocked by collars or arms.

### Scenario B: Matte-Free Portrait Cutout Background Replacement (`cutout`)

1. Place the target new background (e.g., a sunlit coastal terrace plate) onto track `V1`;
2. Place the live-action portrait clip above it on track `V2`;
3. Select the `V2` portrait clip, enable **Effects → AI Portrait Matte**, and switch Mode to **Cutout**;
4. If contrast between the old and new backgrounds is extreme and faint fringing appears around the subject's silhouette, adjust **Erode** to `+2 ~ +6` and **Feather** to `5 ~ 8` for natural blending.

---

## 4. Complete AI Agent (MCP) Automation Script (3-Act 1080p60 Showcase)

Any agent connected to `DirectCut` HTTP MCP (default `http://127.0.0.1:47920/mcp` or headless server `directcut-cli --mcp-serve --port 47935`) can directly reproduce this benchmarked 3-act showcase (`0–3s` original plate → `3–7s` text behind person → `7–10.5s` matte-free coastal background swap):

```jsonc
// 1. Create a 1080p60 project and add V2/V3 video tracks
{ "tool": "new_project", "arguments": { "title": "Portrait_Matte_Case.dcut", "width": 1920, "height": 1080, "fps": 60 } }
{ "tool": "add_track", "arguments": { "kind": "video" } }
{ "tool": "add_track", "arguments": { "kind": "video" } }

// 2. Import natural-light portrait and live-action background
{ "tool": "import_media", "arguments": { "paths": ["D:/assets/portrait_creator_studio.png", "D:/assets/bg_sunlit_coast_studio.png"] } }

// 3. Act 1 (0.0–3.0s): Zero-green-screen original plate + top-left badge
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 0.0, "duration": 3.0 } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 0.2, "duration": 2.6, "text": "ORIGINAL · Matte-Free Live Action", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.24, "y": 0.12 } }

// 4. Act 2 (3.0–7.0s): Enable text_behind on V1 + place blur_reveal large title on V2
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 3.0, "duration": 4.0 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT2_CLIP_ID>", "portrait_matte": { "on": true, "mode": "text_behind", "threshold": 50, "feather": 8, "erode": 0 } } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 3.1, "duration": 3.8, "text": "DIRECTCUT", "size": 240, "bold": true, "color": "#FFD61F", "x": 0.5, "y": 0.44, "animation": "blur_reveal", "animation_duration": 0.85 } }

// 5. Act 3 (7.0–10.5s): Coastal background on V1 + portrait cutout on V2 + slice_split title on V3
{ "tool": "add_clip", "arguments": { "asset_id": "<BG_ID>", "track": "V1", "start": 7.0, "duration": 3.5 } }
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V2", "start": 7.0, "duration": 3.5 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT3_CLIP_ID>", "portrait_matte": { "on": true, "mode": "cutout", "threshold": 50, "feather": 8, "erode": 2 } } }
{ "tool": "add_title", "arguments": { "track": "V3", "start": 7.15, "duration": 3.2, "text": "CUTOUT · MODNet ONNX", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.22, "y": 0.12, "animation": "slice_split", "animation_duration": 0.7, "animation_accent": "#FFD61F" } }

// 6. Import top-layer captions (automatically composited above all foreground portraits)
{ "tool": "import_export_captions", "arguments": { "action": "import", "path": "D:/assets/showcase.srt", "format": "srt" } }
{ "tool": "set_captions", "arguments": { "size": 46, "position": 0.86, "preset": "bold_outline" } }

// 7. Visual spot-check, health check, dual project save & 1080p60 NVENC export
{ "tool": "get_frame", "arguments": { "time": 5.0 } }
{ "tool": "project_health_check", "arguments": {} }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.dcut" } }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.room" } }
{ "tool": "export", "arguments": { "format": "mp4", "height": 1080, "codec": "h264", "quality": "high", "include_audio": false, "output_path": "D:/out/portrait_matte_showcase_1080p60.mp4", "wait": true } }
```

---

## 5. Parameter Tuning Tips & Pitfall Checklist

| Parameter / Scenario | Range | Practical Advice & Caveats |
|---|---|---|
| `threshold` | `0..100` (default `50`) | Controls the foreground confidence cutoff. In low light or complex backgrounds, lower slightly to `42–48` to preserve wispy hair; if background clutter bleeds into the foreground, raise to `52–58`. |
| `feather` | `0..100` (default `8`) | Edge softening pixel band. `5–10` is recommended; for large `text_behind` titles, mild feathering (`6–8`) makes the shoulder-to-letter intersection look remarkably natural. |
| `erode` | `-50..50` (default `0`) | **Positive values shrink inward**, **negative values dilate outward**. When replacing a bright background with a dark night scene, `erode = 2..5` eliminates bright halo edges; use `-2..0` to retain ultra-fine hair strands. |
| Supported Clip Types | `Video` / `Image` only | Enabling `portrait_matte` via `set_effects` on pure `Audio` clips is rejected with a validation error; `copy_attributes` also skips incompatible clips. |
| Recommended Engine for Complex Live Scenes | Prefer `modnet_onnx` | For scenes with large window reflections, skin-colored clothing, or cluttered bookshelves, the offline `builtin_portrait_cv` heuristic may miss regions—be sure to activate `onnx-modnet-portrait`. |
| Track & Text Positioning Relationship | `V(text) > V(person)` | When using `text_behind`, the title clip must sit on a **higher track** than the matted portrait clip (e.g., portrait on `V1`, large title on `V2`). If the text is too small and hides purely inside empty background space, the "passing behind the person" depth cue disappears—span large letters horizontally across shoulders or head edges. |
| Headless CLI Keep-Alive | `stdin` pipe | When launching `directcut-cli --mcp-serve --port <P>` from external scripts, keep `stdin` as a `pipe` (the main thread listens on stdin until `quit`/`exit` or EOF before exiting). |
