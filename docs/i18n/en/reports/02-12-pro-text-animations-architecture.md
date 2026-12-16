> **Languages**: **English** · [简体中文](../../../模块设计/08-DirectCut-12种专业文字动效引擎与MCP架构设计.md) · [日本語](../../ja/reports/02-12-pro-text-animations-architecture.md) · [한국어](../../ko/reports/02-12-pro-text-animations-architecture.md)

# 08 · DirectCut 12 Professional Text Animation Engine & MCP Architecture Design

> Related Commit: `86b2e27` · Inspiration: `@_creatorzz_` 12 Selected Video Text Animations (4 Categories × 3)

---

## 1. Design Goals & Principles

1. **Zero-Plugin Pure Native C++20 Unified Rendering & Export**: The exact same vector typography and time-varying rasterizer serves both desktop WebGPU real-time preview and FFmpeg hardware-accelerated export, eliminating any "preview vs. export mismatch".
2. **Zero Hot-Path Regression**: Once non-looping animations enter their static hold period (`local_t >= animationDuration`), they immediately fall back to the `anim_bucket == -1` static texture cache fast path, preserving zero-redraw behavior for both the 24-slot GPU resident texture pool and SPSC export reuse.
3. **100% Lossless Sparse `.room` Compatibility**: The 5 animation extension fields are written to JSON only when enabled, leaving legacy static titles completely untouched without field pollution.
4. **100% AI-Controllable Without Tool-Count Bloat**: Strictly reuses existing `add_title` and `set_title_style` (discovering all 12 presets via `action='list_animations'`), maintaining zero regression on the **83/83** full-software MCP contract total.

---

## 2. Master Specification of the 4 Categories & 12 Text Animations

| Category (`category`) | Preset ID | Name (ZH / EN) | Preview Sample | Default Duration | Core Visual Math & Rendering Mechanism |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Refined Entrance** (`entrance`) | `mask_reveal` | 遮罩浮现 / Mask Reveal | `FOCUS` | `0.75s` | Baseline-external clipping window based on `ease_out_cubic` + upward Y-axis slide reveal |
| | `blur_reveal` | 虚焦清晰 / Blur Reveal | `CLEAR` | `0.80s` | `1.14x → 1.0x` micro-scale-down + premultiplied-alpha ROI two-pass separable box blur (smoothly approximates Gaussian bokeh with zero transparent-edge dark fringing) |
| | `tracking_expand` | 字距呼吸 / Tracking Expand | `SPACING` | `0.85s` | Expands character tracking by `+0.36em` by glyph index around the line center, then exponentially contracts |
| **High Impact** (`impact`) | `bounce_drop` | 弹性坠落 / Bounce Drop | `IMPACT` | `0.70s` | Gravity rebound curve `ease_out_bounce` + landing Gaussian-pulse Squash micro-compression |
| | `rapid_zoom` | 急速缩放 / Rapid Zoom | `ZOOM` | `0.65s` | Two-stage high-impulse zoom `2.45x → 0.93x → 1.0x` + leading dynamic radial blur |
| | `highlight_underline` | 重点划线 / Highlight Underline | `HIGHLIGHT` | `0.75s` | Text floats into position + rounded-capsule highlight bar sweeps left-to-right underneath (supports custom `animationAccent`) |
| **Stylish Rhythm** (`stylish`) | `char_stagger` | 逐字渐显 / Char Stagger | `DESIGN` | `0.90s` | UTF-16 surrogate-pair-safe glyph splitting; each visible character animates independently across a staggered `44%` window for position, scale, and fade-in |
| | `wave_motion` | 波浪律动 / Wave Motion | `MOTION` | `0.95s` | Modulates sinusoidal vertical lift and `±7.5°` micro-rotation with a `0.62 rad` phase offset per visible glyph; continuous `2π` period with zero jump in loop mode |
| | `outline_fill` | 描边转实心 / Outline Fill | `OUTLINE` | `0.85s` | Renders crisp vector outline independently in the first half (supports `animationAccent`), then left-to-right clipped solid fill sweeps in during the second half |
| **Pro Transitions** (`transition`) | `cross_slide` | 交错滑切 / Cross Slide | `START` / `NEXT` | `0.80s` | When `secondaryText` is provided, primary text slides out left in the first half and secondary text slides in from the right in the second half; otherwise renders dual-layer ghost cross-convergence |
| | `slice_split` | 水平分割 / Slice Split | `SPLIT` | `0.75s` | Splits along the horizontal centerline into upper and lower halves converging from opposite directions at high speed, accompanied mid-way by an `animationAccent` laser-glint cut line |
| | `width_morph` | 宽窄形变 / Width Morph | `MORPH` | `0.85s` | Non-uniform `ease_out_back` elastic snap around the geometric center with `sx: 0.24→1.0 / sy: 1.62→1.0` |

---

## 3. Core Module Implementation Pipeline

1. **Core Model & `.room` Roundtrip (`native/core/`)**:
   - [types.hpp](../../../../native/core/include/directcut/types.hpp) extends `TextStyle` with `animation`, `animation_duration`, `animation_loop`, `animation_accent`, `secondary_text`, and `has_animation()`;
   - [room_io.cpp](../../../../native/core/src/room_io.cpp) implements sparse camelCase (`animationDuration`/`animationLoop`/`animationAccent`/`secondaryText`) serialization/deserialization, unknown-field passthrough allowlisting, and `[0.15, 5.0]` duration clamping in `Project::sanitize()`.
2. **Rasterization Engine & Quantized Cache (`native/media/`)**:
   - [text_renderer.hpp](../../../../native/media/include/directcut/text_renderer.hpp) and [text_renderer.cpp](../../../../native/media/src/text_renderer.cpp): On Windows, uses GDI+ `GraphicsPath` anti-aliased vector paths to render all 12 effects, sharing the extracted `pargb_bitmap_to_rgba()` helper and ROI premultiplied two-pass box blur `apply_separable_box_blur_roi_rgba()` ($O(W_{\text{roi}} \times H_{\text{roi}})$, independent of blur radius); non-Windows platforms retain cross-platform pixel/vector fallbacks;
   - `compute_text_animation_bucket()` returns `-1` during non-looping static steady states, and generates deterministic cache keys during active evolution at 60Hz (120 normalized steps when `animation_loop=true`), passed via [media_exporter.cpp](../../../../native/media/src/media_exporter.cpp) into `compute_text_cache_key()` to drive GPU frame compositing and NVENC/HEVC export.
3. **MCP Protocol Layer (`native/mcp/`)**:
   - [mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp), [mcp_engine.cpp](../../../../native/mcp/src/mcp_engine.cpp), [mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp), and [mcp_tools_effects_export.cpp](../../../../native/mcp/src/mcp_tools_effects_export.cpp): Support direct animation setup in `add_title`, `set_title_style(action="list_animations")` returning the full 4-category 12-item catalog, explicit error guidance on invalid animation IDs, and real-time observability of title styles via `get_project`.
4. **Desktop UI & 5-Tab Gallery (`apps/desktop/`)**:
   - [wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts) and [project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts) lock down the cross-process single source of truth for the catalog and `cloneClipDeep` deep cloning;
   - [InspectorTextSolid.tsx](../../../../apps/desktop/src/renderer/src/components/InspectorTextSolid.tsx) provides a 4-group `<optgroup>` preset selector, duration slider, loop toggle, accent color picker, and `cross_slide` secondary text input;
   - [VisualGalleryModal.tsx](../../../../apps/desktop/src/renderer/src/components/VisualGalleryModal.tsx), [App.tsx](../../../../apps/desktop/src/renderer/src/App.tsx), and [theme.css](../../../../apps/desktop/src/renderer/src/styles/theme.css) add the 5th tab **Text Animations (12)**, where each card features a live CSS `@keyframes` stage matching the C++ animation curves, category filtering across the 4 groups, and one-click apply to the active title or auto-insert as a 3s animated title on an empty track above the playhead.
