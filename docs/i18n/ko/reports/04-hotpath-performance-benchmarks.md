> **언어 / Languages**: [English](../../en/reports/04-hotpath-performance-benchmarks.md) · [简体中文](../../../测试/22-DirectCut热路径极限加速实测基准报告.md) · [日本語](../../ja/reports/04-hotpath-performance-benchmarks.md) · **한국어**

# 22 - DirectCut 핫패스 극한 가속 실측 벤치마크 보고서

> **아카이브 범위**: Phase 3 (타임라인 및 자막 $O(\log N)$ 인덱싱, GPU 정적 텍스처 상주 VRAM 캐시, 내보내기 콘텐츠 지문 무재렌더 재사용 + 3슬롯 SPSC 듀얼 스레드 파이프라인, 그리고 `ShutdownEngine()` 종료 경쟁 상태 근절)  
> **테스트 환경**: NVIDIA RTX PRO 6000 Blackwell Workstation Edition (`Vulkan`), FFmpeg 9.1 LGPL (`h264_nvenc` / `hevc_nvenc` / `prores_ks`), Windows x64  
> **검수 결론**: **5대 풀스택 게이트** 전체가 단번에 올그린 통과——`test:unit` **`59/59`**, `--selftest` **`271/271`**(신규 3개 `PERF.*` 전원 통과), `--format-check` **PASS**(Film print `MAE=0.3093` + 10-bit HLG/PQ 동시 통과), `--bench` 4K 상주 정적 캐시 **`236.52 fps` (`4.23 ms`)** & 1080p 정적 고속 내보내기 **`319.56 fps`**, `test:mcp:full` **`85/85` (`83/83` 도구 + 전 포맷 내보내기)**, `test:ui` **`14/14`**.

---

## 1. 4대 핫패스 아키텍처 수준 최적화 및 동시 종료 경쟁 상태 근절

### 1. 장축 타임라인 구간 이진 인덱스 및 $O(1)$ 자산 조회 ([media_exporter.cpp](../../../../native/media/src/media_exporter.cpp), [text_renderer.cpp](../../../../native/media/src/text_renderer.cpp))
- **메커니즘**:
  - `prepare_project_context()`가 프레임 루프 외부에서 단 한 번 `asset_by_id` 해시 테이블과 각 비디오 트랙의 `prefix_max_end[i] = max_{k <= i} clips[k].end()`, `min_start`, `max_end`, `max_trans`를 구축함;
  - `build_project_layers()`는 프레임당 전체 트랙 순회를 제거하고 `std::lower_bound(prefix_max_end, time_sec - margin)`으로 좌측 무효 슬라이스를 정밀 가지치기하며 `c.start - margin > time_sec` 시 조기 차단하여, 단일 프레임 탐색 복잡도를 $O(N_{\text{clips}} + N_{\text{assets}})$에서 **$O(\log N_{\text{clips}} + k)$**로 낮춤;
  - `resolve_caption_cue_at()`는 먼저 `std::is_sorted`를 검사하여 정렬 상태 적중 시 **힙 할당 없이** 즉시 `std::upper_bound`로 유일 후보 `CaptionOverride`를 찾음으로써, 프레임마다 복사 정렬 + 전체 스캔을 수행하던 $O(M \log M)$에서 **$O(\log M)$**로 단축함(자막 400개 × 1,000회 조회 단 **`0.23 ms`**, 회당 **`0.23 μs`**).

### 2. 불변 프레임 전역 UID 및 GPU 정적 소스 텍스처 상주 캐시 ([media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp), [wgpu_compositor.cpp](../../../../native/gpu/src/wgpu_compositor.cpp))
- **메커니즘**:
  - `VideoFrameRGBA`에 단조 증가 `frame_uid`(최상위 비트 `0` 예약)를 추가하여 [hw_decoder.cpp](../../../../native/media/src/hw_decoder.cpp)와 [scrub_cache.cpp](../../../../native/media/src/scrub_cache.cpp)에서 디코딩 픽셀 생성 시 고유 UID를 부여함;
  - `ClipKind::Text` 및 프레임별 연속 줌이 없는 자막 레이어는 결정론적 64비트 FNV-1a 콘텐츠/스타일 해시로부터 격리 키 `0x8000000000000000 | h`를 생성함(연속적인 `word_pop` / `karaoke_pulse`는 자동으로 `0`을 설정하여 실시간 업로드를 탐);
  - `WgpuCompositor` 소스 텍스처 풀을 **24슬롯**으로 확장해 0이 아닌 `cached_key` 상주 텍스처 보존을 우선하며, 적중 시 **`wgpuQueueWriteTexture` CPU→GPU PCIe 전송을 100% 건너뜀**; 읽기 전용 텔레메트리 `src_tex_cache_hits()` 및 `src_tex_uploads()` 추가.

### 3. 내보내기 프레임 콘텐츠 지문 무재렌더 패스트패스 + 3슬롯 사전 할당 RGBA SPSC 듀얼 스레드 파이프라인 ([media_exporter.cpp](../../../../native/media/src/media_exporter.cpp))
- **메커니즘**:
  - **보수적 완전성 판정** `layers_semantically_equal()`: 전후 프레임의 전체 레이어 수, 모든 레이어의 `src_cache_key != 0`과 가로/세로/Alpha 일치, 및 모든 위치/스케일/회전/자르기/트랜지션/LUT/마스크/그림자 파라미터를 검증함(시간 구동 `fx_stack`이 장착된 경우 전체 GPU 파이프라인 재렌더링 강제);
  - **Layer A 재사용**: 등가 적중 시 `libass` / `master_ffmpeg_vf`가 연결되어 있으면 GPU 합성 및 GPU Readback을 건너뜀;
  - **Layer B 제로카피 재사용**: 등가 적중 시 `master_vf`가 없으면 FFmpeg `AVBufferRef` 참조 카운트만 증가시켜(`av_frame_ref(dup_yuv_ref, prev_yuv_ref)`), **GPU 합성 + Readback + RGBA 복사 + `sws_scale`**을 완전히 생략함;
  - **3슬롯 유계 SPSC 파이프라인**: 메인 스레드가 디코딩/GPU 합성 결과를 사전 할당된 `ExportPipeSlot::rgba`(프레임당 힙 할당 제로)에 기록하고, 독립 인코딩 스레드가 `vsws` / `vframe` / `avcodec_send_frame` / `write_packets` / `on_progress`를 전담하여 동적 모션 비디오도 NVENC 인코딩과 병렬 중첩 실행되도록 함.

### 4. `ShutdownEngine()` 동시 종료 경쟁 상태 근절 ([addon.cpp](../../../../native/addon/src/addon.cpp), [main/index.ts](../../../../apps/desktop/src/main/index.ts))
- **메커니즘**:
  - `addon.cpp`에 `WorkerFlightGuard` + `shutting_down` + `active_workers`를 신설하여 전체 **14개** `AsyncWorker::Execute()`에 진행 중 참조 카운트 보호를 적용함; `ShutdownEngine()`은 먼저 종료 플래그를 세운 뒤 최대 800 ms 동안 모든 활성 워커가 안전하게 빠져나오기를 기다린 후에야 풀과 오디오를 정리함;
  - 데스크톱 `app:report-scrub-test` 종료 시 먼저 `mainWin.destroy()`를 호출해 신규 IPC 요청을 차단한 뒤 안전하게 `shutdownNativeEngine()` + `app.exit()`를 수행하여, 기존의 간헐적 `0xC0000409` (`3221226505`) 종료 경쟁 크래시를 근절함.

---

## 2. 최적화 전후 `--bench` 실기 벤치마크 대조

| 벤치마크 항목 | Phase 3 최적화 전 실측 기준선 | Phase 3 최적화 후 실측 결과 | 변화 / 설명 |
|---|---|---|---|
| **4K 32³ LUT WGSL Compute** `[1]` | `8.95 ms` (`111.69 fps`) | `8.95 ms` (`111.77 fps`) | 111+ fps 안정 유지 |
| **4K 3-Layer Composite + LUT + Mask + Title** `[2]` | `14.64 ms` (`68.32 fps`) | `14.45 ms` (`69.21 fps`) | — |
| **4K 3-Layer Dual-Slot Staging Ring** `[2b]` | `9.20 ms` (`108.64 fps`) | `9.30 ms` (`107.52 fps`) | — |
| **4K 3-Layer + GPU 정적 텍스처 상주 캐시** `[5]` *(신규)* | — *(대조 기준선 `[2b]` `9.30 ms` / `[2]` `14.45 ms`)* | **`4.23 ms` (`236.52 fps`, `p50=4.13 ms`)** | **실측 `2.20×` vs `[2b]` (`3.42×` vs `[2]`), 무재전송 적중 51회 / 초기 업로드 3회** |
| **1080p Preview Staging Ring** `[2b]` | `6.40 ms` (`156.36 fps`) | `6.36 ms` (`157.36 fps`) | — |
| **12fps ScrubCache mmap 역재생** `[3]` | `0.69 ms` (`1,455.05 fps`) | `0.80 ms` (`1,253.18 fps`) | 마이크로초/서브밀리초급 무디코딩 읽기 |
| **400 Caption Overrides × 1,000회 조회** `[4]` *(신규)* | `1.16 ms` *(미정렬 `upper_bound` 폴백 경로)* | **`0.23 ms` (회당 `0.23 μs`)** | **`5.10×` 가속 & 제로 힙 할당** |
| **1080p 150프레임 동적 비디오 전체 파이프라인 내보내기 (`h264_nvenc` + LUT)** `[6b]` *(신규)* | — | **`1,386.80 ms` (`108.16 fps`)** | 디코딩/GPU와 `sws_scale`/NVENC 듀얼 스레드 중첩으로 `108+ fps` 돌파 |
| **1080p 150프레임 정적 구간 내보내기 (콘텐츠 지문 + YUV Ref 재사용)** `[6a]` *(신규)* | — | **`469.39 ms` (`319.56 fps`, `reused=149/150`)** | 149프레임의 GPU 합성 + Readback + `sws_scale` 생략, 동적 전체 흐름 대비 **`2.95×`** 빠름 (인코딩/먹싱 부하만 존재하며 렌더링 연산 거의 0) |

---

## 3. 전량 5대 듀얼 트랙 게이트 최신 실측 검수 기록

| 게이트 명령 | 테스트 항목 | 최신 실측 결론 |
|---|---|---|
| `pnpm test:unit && pnpm typecheck && pnpm build` | TS 24 suites (6개 속성 테스트 포함), 타입 검사, 데스크톱 빌드 | **59 passed, 0 failed**, 0 TS errors, Electron 빌드 성공 |
| `pnpm selftest` | 네이티브 엔진 258 + FFmpeg 6 + 속성 테스트 10 + Phase 3 신규 3 (`PERF.*`) | **271 passed, 0 failed (`SELFTEST OK`)**<br>• `PERF.timeline_binary_search_and_caption_parity` (`cap=1 px=1`)<br>• `PERF.gpu_static_tex_cache_zero_reupload` (`uploads=2 hits=18 diff=0`)<br>• `PERF.export_fastpath_reuse_and_pipeline_parity` (`frames=120 reused=59 dur=4.000000 diff=11024514`) |
| `pnpm format-check` | `Film print` 32³ LUT 컬러 차트 및 256 계조 + H.264/HEVC 16:9 & 9:16 + 10-bit HLG/PQ | **`FORMAT_CHECK OK`** (`MAE=0.3093`, `max_abs_err=1/255`, HLG/PQ 동시 `patch_fidelity=OK`) |
| `pnpm test:mcp:full` | 실제 격리 데스크톱 83개 도구 전량 커버리지 + NVENC / 9:16 / ProRes / 10-bit HLG + `--scrub-test` | **85 passed, 0 failed (`31.52s`, `MCP SELFTEST OK`)**, `called=83/83 missing=none`, `scrub rc=0` |
| `pnpm test:ui` | 순수 Node CDP 클릭 수준 데스크톱 UI 자동화 + 1280×720 제로 오버플로 감사 + 스크롤/추적 검증 | **14 passed, 0 failed (`17.79s`, `UI E2E SELFTEST OK`)**, `exceptions=0, consoleErrors=0` |
