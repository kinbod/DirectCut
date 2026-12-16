> **언어 / Languages**: [English](../../en/reports/07-dual-review-qa-verification-report.md) · [简体中文](../../../测试/27-DirectCut-双工审片闭环实测验收报告.md) · [日本語](../../ja/reports/07-dual-review-qa-verification-report.md) · **한국어**

# DirectCut 듀얼 리뷰 시각 2차 검수 폐쇄 루프 실측 검증 보고서 (`v1.1.0`)

> **작성자**: 팡즈웨이 (DirectCut Project)  
> **테스트 대상**: `#75 verify_export_qa` (단조로운 고정 샷 / 하이라이트 과다노출 / 자막 Y축 점프 / `repair_patches`) 및 `#76 view_contact_sheet` (`review_36` / `review_108` 페이지 분할 보드 / `source="file"` 직접 스캔 / `output_dir` 디스크 저장)  
> **실측 결론**: 5대 핵심 게이트 모두 단번에 통과 (**`selftest 276/276`**, **`test:unit 60/60`**, **`typecheck+build 0 err`**, **`test:mcp 85/85` [`called=83/83 missing=none`]**, **`test:ui 14/14` [`exceptions=0, consoleErrors=0`]**).

---

## 1. 변경 내역 목록 (순수 DirectCut 코어)

1. [native/media/include/directcut/media_engine.hpp](../../../../native/media/include/directcut/media_engine.hpp)
   - `ExportQaOptions` 신규 추가: `max_static_shot_sec = 4.2`, `overexposure_luma_pct = 12.0`, `subtitle_jump_ratio = 0.06`.
   - 구조체 `ExportQaSubtitleJump` 신규 추가; `ExportQaReport` 신규 추가: `overexposed_frames`, `peak_overexposure_pct`, `static_shot_segments`, `overexposed_segments`, `subtitle_y_jumps`.
2. [native/media/src/export_qa.cpp](../../../../native/media/src/export_qa.cpp)
   - 단일 패스 `160×90` 디코딩 스캔 루프 내 구현:
     - 하이라이트 과다노출 감지 (`luma >= 245` 픽셀 비율 집계, `OVEREXPOSED_FRAMES` 트리거);
     - 단조로운 고정 샷 감지 (`mad < 6.5 && luma_delta < 10.0`이 `max_static_shot_sec`를 초과하고 `freeze_segments`와 겹침 `< 80%`일 때 `STATIC_SHOT_TOO_LONG` 트리거);
     - 하단 자막 수직 점프 감지 (하단 자막 영역 Y 좌표를 스캔하여 비하드컷 프레임 `mad < 22.0` 시 `subtitle_y_jumps` 기록, `SUBTITLE_Y_JUMP` 트리거).
3. [native/mcp/src/mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp) & [native/mcp/src/mcp_tools_v190.cpp](../../../../native/mcp/src/mcp_tools_v190.cpp)
   - `#75 verify_export_qa`: 위 3가지 임계값 파라미터를 노출하고 `repair_patches[]` (`issue_code`, `severity`, `summary`, `suggested_tool`, `arguments_hint`, `time`) 출력.
   - `#76 view_contact_sheet`: `source: "file"` + `path` MP4/MOV 직접 스캔, `preset: "custom" | "review_36" | "review_108"`, `count (1..108)`, `cols (1..8)`, `frames_per_sheet (1..36)`, `jpeg_quality (2..15)` 및 `output_dir` (`review_sheet_01.jpg..review_sheet_NN.jpg`로 디스크 저장) 신규 추가.
4. 자동화 회귀 테스트 스위트:
   - [native/cli/src/main.cpp](../../../../native/cli/src/main.cpp): `DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2` 추가;
   - [scripts/mcp-e2e-selftest.mjs](../../../../scripts/mcp-e2e-selftest.mjs): `DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches` 추가.

---

## 2. 전체 게이트 실측 요약표

| 게이트 스위트 | 실행 명령 | 실측 결과 | 소요 시간 / 핵심 로그 |
| :--- | :--- | :--- | :--- |
| **C++20 네이티브 자체 테스트** | `pnpm selftest` | **276 passed, 0 failed** | `SELFTEST OK` |
| **프론트엔드 단위 테스트** | `pnpm test:unit` | **60 passed, 0 failed** | `319.34 ms` |
| **타입 체크 및 빌드** | `pnpm typecheck && pnpm build` | **0 errors** | main `256ms` / preload `12ms` / renderer `1.05s` |
| **실제 HTTP MCP E2E** | `pnpm test:mcp` | **85 passed, 0 failed** | `17.06 s`, `called=83/83 missing=none` |
| **데스크톱 CDP 클릭 레벨 UI E2E** | `pnpm test:ui` | **14 passed, 0 failed** | `220.46 s`, `exceptions=0 consoleErrors=0` |

---

## 3. 전용 테스트 케이스 핵심 출력 증거

### 3.1 C++ 네이티브 엔진 전용 (`pnpm selftest`)
- `[OK] V190_WAVE1.verify_export_qa_clean_defective_and_cut_sheet - clean_score=100 bad_score=0 tail_blk=1 img=1`
- `[OK] V190_WAVE1.view_contact_sheet_and_scopes_12_hues - tiles=4 red_pct=100.000000`
- `[OK] DUAL_REVIEW.high_density_contact_sheet_36_108_and_qa_v2 - st=1 ox=1 sj=1 imgs108=3 files=1`
  - 검증 내용: `5.2s` 저모션 고정 샷 MP4 (`st=1`), 고휘도 과다노출 백색 화면 MP4 (`ox=1`), 하단 자막 수직 위치가 `0.88`에서 `0.66`으로 점프하는 MP4 (`sj=1`) 생성 검증 및 `review_36` / `review_108` 페이지 분할 보드 생성 (`imgs108=3`)과 `output_dir` 디스크 저장 (`files=1`).

### 3.2 실제 HTTP MCP E2E 전용 (`pnpm test:mcp`)
- `[PASS] MCP.initialize_v2_0_0 — name=DirectCut title=DirectCut version=1.1.0`
- `[PASS] MCP.tools_list_83 — count=83 missing=none`
- `[PASS] V190.view_contact_sheet_timeline_and_asset — tl=47778B(728x272) asset=31498B`
- `[PASS] V190.verify_export_qa_metrics_and_cut_sheet — score=90 dim=640x360 sheet=21918B blackDet=true`
- `[PASS] DUAL_REVIEW.contact_sheet_36_108_and_qa_repair_patches — 36=36 108imgs=3 disk=true ox=true patch=true`
  - 실제 Streamable HTTP JSON-RPC 2.0 엔드포인트를 통해 검증: `review_36`은 `36`칸 좌표 메타데이터를 반환했고, `review_108`은 `3`장의 Base64 JPEG를 출력하여 디스크에 저장했으며(`disk=true`), `verify_export_qa`는 과다노출 완성본에 대해 경고를 발생시키고(`ox=true`) 구조화된 `repair_patches` 수정 제안을 생성함(`patch=true`).
- `[PASS] MCP.100pct_all_83_tools_called_and_passed — called=83/83 missing=none`

### 3.3 데스크톱 CDP UI E2E (`pnpm test:ui`)
- 14개 전체 UI 테스트 케이스 통과(`UI.01_boot_and_core_layout`부터 `UI.14_track_headers_full_height_scroll_alignment` 및 `UI.11_zero_console_errors_and_uncaught_exceptions` 포함), 콘솔 오류나 미처리 예외 전무.
