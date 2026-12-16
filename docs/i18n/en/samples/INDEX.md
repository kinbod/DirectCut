> **Languages**: **English** · [简体中文](../../../../samples/INDEX.md) · [日本語](../../ja/samples/INDEX.md) · [한국어](../../ko/samples/INDEX.md)

# DirectCut Built-in Default Media & 5 Community Case Libraries Index (`samples/`)

This directory provides two out-of-the-box open-source asset suites:
1. **[`samples/media/`](../../../../samples/media/) (Basic Demo Media Pack, 7 items)**: Natively generated with local **MiniMax H3-Image** and **MiniMax H3** for first-launch onboarding and core regression tests (one-click import via **`Demo`** or **`+ Load Demo Media`** in the MEDIA panel).
2. **[`samples/cases/`](../../../../samples/cases/) (Built-in 5 Real-World Community Case Libraries, 25 files, total `9,933,046 B` / `9.47 MB`)**: Lightweight HD sample project packs modeled after acclaimed real-world Editroom community workflows. Supports one-click **"Open Project"** or **"✨ AI Showcase"** inside the app's **Cases** modal, and full automation via MCP `#65 case_library` (also bundled in [`apps/desktop/electron-builder.yml`](../../../../apps/desktop/electron-builder.yml) `extraResources`).

---

## 1. Basic Default Media Inventory ([`samples/media/`](../../../../samples/media/))

| # | Filename | Type | Resolution / Aspect | Generator Engine | Core Test Scenarios |
|---|---|---|---|---|---|
| 01 | `01_coastal_cafe_16x9.mp4` | Video (with audio) | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 16:9 main-track playback, Look / 3D LUT grading, transitions, and natural ocean ambience |
| 02 | `02_sunny_street_portrait_9x16.mp4` | Video (voiced dialogue) | `720×1280` (`9:16`) | H3-Image → MiniMax H3 (`turbo8` + `kj_sol`) | 9:16 vertical native aspect & 16:9 pillarboxing, native English dialogue, voice isolation, and audio ducking |
| 03 | `03_golden_retriever_run_16x9.mp4` | Video (voiced high-motion) | `1280×720` (`16:9`) | H3-Image → MiniMax H3 (`pih3_1_5_4step` + `kj_sol`) | High-motion tracking, 7-dimension AI quality scoring, Auto Edit montage, and speed curves |
| 04 | `04_sunlit_coffee_desk_16x9.jpg` | Image | `1920×1080` (`16:9`) | MiniMax H3-Image (`4MP`) | Still-frame placement, Ken Burns push/pull motion, Levels histogram, and 7-range Hue/Sat grading |
| 05 | `05_botanical_poster_2x3.jpg` | Image | `1080×1620` (`2:3`) | MiniMax H3-Image (`4MP`) | 2:3 vertical still framing with letterbox/pillarbox, rounded feathered masks, and PiP compositing |
| 06 | `06_greenscreen_host_1x1.jpg` | Image (solid green screen) | `1080×1080` (`1:1`) | MiniMax H3-Image (`4MP`, 4:4:4) | 1:1 square aspect test, 48³ Chroma Key green-screen matting, and spill suppression |
| 07 | [`07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a) | Audio only | `48kHz Stereo` (`124 BPM`) | Deterministic synthesized drums + electric piano chords | STFT 124 BPM beat detection, timeline waveform, Auto Edit beat-sync, ducking, and `-14 LUFS` normalization (also shared BGM for [`samples/cases/`](../../../../samples/cases/)) |

---

## 2. Built-in 5 Community Case Libraries ([`samples/cases/`](../../../../samples/cases/) · 25 Files · `9.47 MB`)

### 2.1 SSOT Catalog, Templates & Thumbnails (11 Files)
- **SSOT Catalog**: [`samples/cases/catalog.json`](../../../../samples/cases/catalog.json) (`9,841 B`, containing 6-language titles & descriptions for `en / zh-CN / ja / fr / de / ko`, `prompt`, `highlights`, and `recommendedExport`)
- **5 Zero-Hardcoded-Path Project Templates ([`samples/cases/templates/`](../../../../samples/cases/templates/) `*.room.json`)**: All use `{{CASES_MEDIA}}` and `{{DEMO_MEDIA}}` placeholders, resolved dynamically at runtime to local absolute paths by C++ `McpEngine` and Electron main-process `caseLibrary.ts`:
  1. [`case1_kiwi_vertical.room.json`](../../../../samples/cases/templates/case1_kiwi_vertical.room.json) (`10,042 B` · `1080×1920` 9:16 · 9 clips / 4 assets · `6.80s` · `@KiwiCoderWu`)
  2. [`case2_kobin_kintsugi.room.json`](../../../../samples/cases/templates/case2_kobin_kintsugi.room.json) (`16,268 B` · `1920×1080` 16:9 · 11 clips / 5 assets · `13.57s` · `@KobinFlow`)
  3. [`case3_birthday_montage.room.json`](../../../../samples/cases/templates/case3_birthday_montage.room.json) (`10,751 B` · `1920×1080` 16:9 · 8 clips / 4 assets · `5.45s` · `@robbietilton`)
  4. [`case4_podcast_greenscreen.room.json`](../../../../samples/cases/templates/case4_podcast_greenscreen.room.json) (`9,742 B` · `1920×1080` 16:9 · 8 clips / 3 assets · `10.77s` · `YouTube & Podcast`)
  5. [`case5_alpine_hdr_headless.room.json`](../../../../samples/cases/templates/case5_alpine_hdr_headless.room.json) (`5,784 B` · `1920×1080` 16:9 HDR · 4 clips / 2 assets · `4.80s` · `Jarlan Perez`)
- **5 Real `480×270` JPEG Thumbnails ([`samples/cases/thumbs/`](../../../../samples/cases/thumbs/) `*.jpg`)**:
  - [`case1_kiwi_vertical.jpg`](../../../../samples/cases/thumbs/case1_kiwi_vertical.jpg) (`17,399 B`), [`case2_kobin_kintsugi.jpg`](../../../../samples/cases/thumbs/case2_kobin_kintsugi.jpg) (`19,781 B`), [`case3_birthday_montage.jpg`](../../../../samples/cases/thumbs/case3_birthday_montage.jpg) (`39,599 B`), [`case4_podcast_greenscreen.jpg`](../../../../samples/cases/thumbs/case4_podcast_greenscreen.jpg) (`28,419 B`), [`case5_alpine_hdr_headless.jpg`](../../../../samples/cases/thumbs/case5_alpine_hdr_headless.jpg) (`42,884 B`)

### 2.2 Dedicated Lightweight HD Media Pack ([`samples/cases/media/`](../../../../samples/cases/media/) · 14 Files)

| Case | Filename | Specs & Encoding Notes | Size |
|---|---|---|---:|
| **Case 1** | `case1_game_slice_01_9x16.mp4` | `540×960` vertical gameplay capture (H.264 CRF 24, `+faststart`, 48kHz AAC) | `1,145,604 B` |
| **Case 1** | `case1_game_slice_02_9x16.mp4` | `540×960` vertical combo juice slice (H.264 CRF 24, `+faststart`, 48kHz AAC) | `1,091,566 B` |
| **Case 1** | `case1_kiwi_vo_zh.m4a` | Upbeat Chinese ad voiceover (48kHz 128k AAC) | `91,926 B` |
| **Case 2** | `case2_kintsugi_gold_16x9.mp4` | `960×540` 24K liquid kintsugi tea bowl (H.264 CRF 23, `+faststart`) | `453,717 B` |
| **Case 2** | `case2_watch_gears_16x9.mp4` | `960×540` pocket watch brass gears (for `0.45×` SpeedRamp, H.264 CRF 23) | `1,061,657 B` |
| **Case 2** | `case2_gold_foil_16x9.mp4` | `960×540` black velvet & gold foil texture shot (H.264 CRF 23) | `737,140 B` |
| **Case 2** | `case2_kintsugi_frame_overlay.png` | Lossless `1920×1080` RGBA transparent 2.39:1 black-gold cinema scope matte | `19,499 B` |
| **Case 3** | `case3_birthday-party_cake_throw_16x9.mp4` | `960×540` strawberry cake toss moment (for `0.55×` slow-mo & push-in, H.264 CRF 24) | `1,015,690 B` |
| **Case 3** | `case3_birthday-party_candles_16x9.mp4` | `960×540` blowing out birthday candles shot (H.264 CRF 24) | `636,320 B` |
| **Case 3** | `case3_party_toast_16x9.mp4` | `960×540` friends clinking glasses shot (H.264 CRF 24) | `715,544 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.mp4` | `960×540` flat green-screen host (CRF 21 for clean chroma edge + 48kHz native voice) | `1,059,425 B` |
| **Case 4** | `case4_greenscreen_host_voiced_16x9.srt` | Matching English sidecar captions (with intentional typos for `captionFixes` demo) | `298 B` |
| **Case 4** | `case4_podcast_studio_bg_16x9.jpg` | `1920×1080` sunlit oak podcast studio backdrop (JPEG Q86) | `245,860 B` |
| **Case 5** | `case5_hdr_alpine_sunset_16x9.mp4` | `1280×720` alpine golden-red sunset HDR aerial shot (CRF 22) | `1,448,290 B` |

> Shared 124 BPM music track uniformly reuses [`samples/media/07_upbeat_124bpm_demo.m4a`](../../../../samples/media/07_upbeat_124bpm_demo.m4a) (zero duplication). Total bundle size: **25 files, `9,933,046 B` (`9.47 MB <= 10 MB`)**.

---

## 3. Dual-Track Prompt Archive ([`samples/prompts/`](../../../../samples/prompts/))

- [`samples/prompts/raw/`](../../../../samples/prompts/raw/): Original Chinese creative briefs
- [`samples/prompts/expanded_h3/`](../../../../samples/prompts/expanded_h3/): H3-Image 4MP single-paragraph English prompts
- [`samples/prompts/video_h3/`](../../../../samples/prompts/video_h3/): MiniMax H3 `I2VA` three-part multimodal video prompts verified with `h3_director_cli.py lint` (0 errors, 0 warnings)
- [`samples/prompts/prompt_pairs.json`](../../../../samples/prompts/prompt_pairs.json): Dual-track image generation metadata index
