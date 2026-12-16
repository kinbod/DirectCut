> **언어 / Languages**: [English](../../en/reports/06-portrait-matte-benchmark-report.md) · [简体中文](../../../测试/26-DirectCut-无绿幕AI人像抠像与一键字在人后真机实测报告.md) · [日本語](../../ja/reports/06-portrait-matte-benchmark-report.md) · **한국어**

# 26 · DirectCut 그린스크린 없는 AI 인물 누끼 및 원클릭 '인물 뒤 텍스트' 실기 검증 보고서

> 대상 커밋: `001a97c` (`feat(ai): add green-screen-free portrait matting (MODNet + CV fallback) and one-click text-behind-person`)  
> 검증 환경: Windows 11 x64 · `DirectCut CLI v1.0.0` · `ONNX Runtime 1.28.2 (C API v28)` · `h264_nvenc`

![DirectCut 그린스크린 없는 AI 인물 누끼 및 원클릭 인물 뒤 텍스트 실제 2K 촬영 비교 검증 이미지](../../../assets/portrait-matte-showcase.jpg)

---

## 1. 전체 저장소 듀얼 트랙 자동화 검증 게이트 요약

모든 코드 변경 사항은 커밋 전 전체 C++20 / 프론트엔드 / 실제 HTTP MCP / Electron CDP UI 엔드투엔드 검증을 통과했습니다:

| 번호 | 자체 테스트 게이트 | 실행 명령 | 실측 결과 | 인물 매팅 전용 회귀 커버리지 |
|---:|---|---|---|---|
| 1 | **C++20 네이티브 빌드** | `cmake --build native/build --config Release --target directcut-cli -j 4 && pnpm build:addon` | **0 error** | `types`/`room_io`/`onnx_runtime_runner`/`media_exporter`/`mcp`/`addon` 전체 빌드 통과 |
| 2 | **C++20 헤드리스 자체 테스트** | `pnpm selftest` | **275 passed, 0 failed (`SELFTEST OK`)** | `V190_WAVE1`에서 `matting_onnx`를 포함한 `tools=83 models=9` 검증; `PORTRAIT_MATTE.room_roundtrip_cutout_and_text_behind_pixels` 실측 `sparse=1 rt=1 cutout=1 textBehind=1 front=1 occ=1 bg=1` |
| 3 | **프론트엔드 단위 테스트 및 타입 빌드** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed · 0 TS errors** | [project.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/project.test.ts)에서 `PortraitMatte` 복제, 속성 복사/붙여넣기 및 `'matting_onnx'` 정규화 커버 |
| 4 | **실제 HTTP MCP E2E** | `pnpm test:mcp` | **84 passed, 0 failed (`called=83/83 missing=none`, `17.61s`)** | `PORTRAIT_MATTE.cutout_and_text_behind_via_mcp`에서 오디오 거부 판정 `audRej=true`, `cutDiff=true`, `tbDiff=true` 검증 |
| 5 | **Electron CDP 클릭 레벨 UI** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`, `18.05s`)** | `UI.02`에서 설정 페이지 모델 카드 `cards=9`, `modnet=true`, `onnxReady=true` 검증 |

---

## 2. 실제 2K 자연광 촬영 소스 A/B 듀얼 엔진 실측

### 2.1 테스트 소스 및 온디맨드 모델 다운로드

- **인물 소스**: `2560×1440` PNG (`3,703,879 B`), 햇빛이 드는 통유리창 실내 스튜디오 정면 상반신 사진(배경은 웜화이트 커튼과 짙은 원목 책장, **그린스크린 전혀 없음**).
- **배경 교체 소스**: `2560×1440` PNG (`4,175,450 B`), 맑은 해변 유리 테라스 실사 스틸컷.
- **온라인 모델 온디맨드 다운로드 실측**: MCP `model_manager({ action: "download", model_id: "onnx-modnet-portrait", activate: true })`를 통해 공식 저장소(`Xenova/modnet/resolve/main/onnx/model.onnx`)에서 다운로드 및 활성화 완료:
  - 다운로드 및 활성화 소요 시간: **`6,199.3 ms`**
  - 모델 크기 및 체크섬: **`25,888,640 bytes`** (SHA-256: `07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9`)
  - 라이선스 및 저장 경로: `Apache-2.0`, 사용자 로컬 디렉터리에 `modnet_photographic_portrait_matting.onnx`로 저장, 활성 슬롯 `active.matting_onnx = "onnx-modnet-portrait"`.

### 2.2 성능 벤치마크 및 64슬롯 LRU 캐시 실측 데이터

헤드리스 서비스 `directcut-cli --mcp-serve --port 47935`를 통해 `1920×1080 @ 60fps` 프로젝트 환경에서 MCP `get_frame` 엔드투엔드 왕복 소요 시간을 실측했습니다:

| 추론 엔진 | 합성 모드 | 첫 프레임 콜드 추론 시간 | 동일 프레임 재히트(64슬롯 LRU 캐시) | 캐시 가속비 | 렌더링 프레임 PNG 크기 |
|---|---|---:|---:|---:|---:|
| **`builtin_portrait_cv`** (0MB 오프라인 폴백) | `text_behind` (인물 뒤 텍스트 + 최상단 자막) | `40.26 ms` | `15.01 ms` | `2.68×` | `350,861 B` |
| **`builtin_portrait_cv`** (0MB 오프라인 폴백) | `cutout` (해변 배경 교체) | `111.05 ms` | `15.70 ms` | `7.07×` | `420,688 B` |
| **`modnet_onnx`** (`onnx-modnet-portrait`) | `text_behind` (인물 뒤 텍스트 + 최상단 자막) | `275.59 ms` | `15.66 ms` | `17.60×` | `351,943 B` |
| **`modnet_onnx`** (`onnx-modnet-portrait`) | `cutout` (해변 배경 교체, 기본 파라미터) | `117.54 ms` | `21.04 ms` | `5.59×` | `429,829 B` |
| **`modnet_onnx`** (`threshold=52, feather=6, erode=4`) | `cutout` (파라미터 미세 조정 재계산) | `132.19 ms` | — | — | `428,434 B` |

### 2.3 실기 프레임별 육안 검증 결론

1. **오프라인 폴백 엔진 (`builtin_portrait_cv`) 실제 성능**:
   - 외부 네트워크가 전혀 없고 모델이 다운로드되지 않은 환경에서도 크래시 없이(zero-crash) 매팅 및 샌드위치 레이어 합성을 완주합니다.
   - 고대비의 복잡한 실제 자연광 배경(우측 강한 역광의 웜화이트 커튼 밝기가 얼굴 하이라이트 피부와 유사하고, 상단 머리카락 경계가 천장 샘플링 영역에 인접한 경우)에서는 순수 색차 및 피부색 사전 휴리스틱으로 인해 얼굴 하이라이트 영역과 우측 어깨 윤곽에서 국부적인 누락이 발생합니다(쇼케이스 이미지 4번 칸 좌측 비교 참조). **적합 용도: 오프라인 비상 대응, 경량 가편집 프리뷰 또는 단색의 단순한 배경.**
2. **신경망 엔진 (`modnet_onnx`) 실제 성능**:
   - **원클릭 「인물 뒤 텍스트」(쇼케이스 이미지 2번 칸)**: 머리카락, 양쪽 귀 외곽선, 목선 및 셔츠 깃이 밝은 노란색 `DIRECTCUT` 대형 타이틀을 빈틈없이 가려주며, 하단 `bold_outline` 중문 토크 자막은 최전경 레이어 위에 들뜸이나 계단 현상 없이 선명하게 유지됩니다.
   - **그린스크린 없는 배경 교체(쇼케이스 이미지 3번 칸 & 4번 칸 우측)**: 복잡한 창틀과 책장 배경이 깔끔하게 분리되며, 화창한 해변 테라스에 합성한 후에도 머리카락 경계가 부드럽고 자연스러우며 기존 벽면 색 번짐(spill)이 없습니다. 파라미터 조정(`erode: 4`)으로 어깨선의 밝은 테두리를 한층 더 깔끔하게 조일 수 있습니다.

---

## 3. 10.5s `1080p60` 사례 완성본 내보내기 및 이중 프로젝트 호환성 검증

MCP를 통해 3막 구성의 `1920×1080 @ 60fps` 전체 데모 프로젝트를 편성(`0–3.0s` 원본 → `3.0–7.0s` `text_behind` + `blur_reveal` 모션 타이틀 → `7.0–10.5s` `cutout` 해변 교체 + `slice_split` 타이틀, 전 구간 최상단 중문 자막 포함):

1. **이중 프로젝트 파일 저장 검증**:
   - `portrait_matte_case.dcut`: **`9,217 bytes`** (쓰기 성공)
   - `portrait_matte_case.room`: **`9,217 bytes`** (`.dcut`와 바이트 수준 양방향 무손실 등가)
2. **내보내기 전 상태 점검 (`project_health_check`)**:
   - 점수 **`94`** (`errors: 0`, V2 막간 타이틀 간격에 따른 일반 `TIMELINE_GAP` 알림 1건만 존재).
3. **NVENC 1080p60 내보내기 및 `ffprobe` 실측**:
   - 인코더: `h264_nvenc` (`quality: "high"`), 내보내기 소요 시간: **`7,103.9 ms`**, 파일 크기: **`7,582,550 bytes`**;
   - `ffprobe` 스트림 정보: `h264 (High)` / `yuv420p` / `bt709` / `1920x1080` / `60/1 fps` / `nb_frames = 630` / `duration = 10.500000s` / `bit_rate = 5,774,491 bps`.
4. **단일 패스 내보내기 QA 및 컨택트 시트 (`verify_export_qa` + `view_contact_sheet`)**:
   - `verify_export_qa`: `passed: true`, `sampled_frames = 126`, **`black_frames = 0`**, **`edge_safe_violations = 0`**, `cut_contact_sheet = 644×364 (2 pairs)`; 종합 점수 `70`은 3개 막 모두 정지된 2K 실사 이미지를 2초 이상 유지함에 따라 발생한 예상 범위 내 3건의 `FREEZE_FRAMES` 알림(`0.25s–2.92s`, `3.42s–5.92s`, `7.00s–9.92s`)에 기인합니다.
   - `view_contact_sheet`로 6프레임 3×2 컨택트 시트를 생성했으며, 육안 검수를 통해 3막 전환 리듬과 자막 안전 영역 위치가 모두 정확함을 확인했습니다.
