> **언어 / Languages**: [English](../../en/reports/02-12-pro-text-animations-architecture.md) · [简体中文](../../../模块设计/08-DirectCut-12种专业文字动效引擎与MCP架构设计.md) · [日本語](../../ja/reports/02-12-pro-text-animations-architecture.md) · **한국어**

# 08 · DirectCut 12종 프로페셔널 텍스트 애니메이션 엔진 및 MCP 아키텍처 설계

> 관련 커밋: `86b2e27` · 영감 출처: `@_creatorzz_` 영상 텍스트 애니메이션 12선 (4대 카테고리 × 3)

---

## 1. 설계 목표 및 원칙

1. **플러그인 없는 순수 네이티브 C++20 렌더링 및 내보내기 통합**: 동일한 벡터 타이포그래피와 시변 래스터라이저가 데스크톱 WebGPU 실시간 프리뷰와 FFmpeg 하드웨어 가속 내보내기를 모두 처리하여 "프리뷰와 내보내기 불일치"를 원천 차단함.
2. **핫패스 성능 저하 제로**: 비루프 애니메이션이 정적 유지 구간(`local_t >= animationDuration`)에 진입하면 즉시 `anim_bucket == -1` 정적 텍스처 캐시 패스트패스로 복귀하여, 24슬롯 GPU 상주 텍스처와 SPSC 내보내기 재사용의 제로 재렌더링을 유지함.
3. **100% `.room` 무손실 희소(Sparse) 호환**: 5개의 애니메이션 확장 필드는 활성화된 경우에만 JSON에 기록되어, 기존 정적 타이틀에 어떠한 필드 오염도 발생시키지 않음.
4. **도구 총수 팽창 없는 100% AI 제어 가능성**: 기존 `add_title`과 `set_title_style`을 엄격히 재사용하고(`action='list_animations'`로 전체 12개 프리셋 탐색), **83/83** 전체 소프트웨어 MCP 계약 총수의 회귀 제로를 유지함.

---

## 2. 4대 카테고리 12종 애니메이션 사양 총괄표

| 카테고리 (`category`) | 프리셋 ID | 이름 (KO / ZH / EN) | 프리뷰 샘플 | 기본 길이 | 핵심 시각 수학 및 렌더링 메커니즘 |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **고급 등장** (`entrance`) | `mask_reveal` | 마스크 리빌 / 遮罩浮现 / Mask Reveal | `FOCUS` | `0.75s` | `ease_out_cubic` 기반 베이스라인 외부 클리핑 윈도우 + Y축 상향 슬라이드 등장 |
| | `blur_reveal` | 블러 해제 / 虚焦清晰 / Blur Reveal | `CLEAR` | `0.80s` | `1.14x → 1.0x` 미세 축소 + 프리멀티플라이드 알파 ROI 2패스 분리형 박스 블러 (가우시안 보케를 부드럽게 근사하며 투명 경계 검은 테두리 제거) |
| | `tracking_expand` | 자간 호흡 / 字距呼吸 / Tracking Expand | `SPACING` | `0.85s` | 행 중심을 기준으로 글자 인덱스에 따라 `+0.36em` 자간을 펼친 뒤 지수적으로 수렴 |
| **강한 임팩트** (`impact`) | `bounce_drop` | 바운스 낙하 / 弹性坠落 / Bounce Drop | `IMPACT` | `0.70s` | 중력 반동 곡선 `ease_out_bounce` + 착지 시 가우시안 펄스 Squash 미세 압축 |
| | `rapid_zoom` | 급속 줌 / 急速缩放 / Rapid Zoom | `ZOOM` | `0.65s` | `2.45x → 0.93x → 1.0x` 2단계 고충격량 줌 + 전반부 동적 방사형 블러 |
| | `highlight_underline` | 하이라이트 밑줄 / 重点划线 / Highlight Underline | `HIGHLIGHT` | `0.75s` | 텍스트 부상 안착 + 하단에서 좌→우로 둥근 캡슐형 하이라이트 강조 바 스윕 (사용자 지정 `animationAccent` 지원) |
| **스타일리시 리듬** (`stylish`) | `char_stagger` | 글자별 순차 등장 / 逐字渐显 / Char Stagger | `DESIGN` | `0.90s` | UTF-16 서로게이트 페어 안전 분할로 각 가시 문자가 `44%` 시차 윈도우에서 독립적으로 이동, 스케일 및 페이드인 |
| | `wave_motion` | 웨이브 모션 / 波浪律动 / Wave Motion | `MOTION` | `0.95s` | 가시 문자 인덱스별로 `0.62 rad` 위상차 사인파 승강 및 ±7.5° 미세 회전 변조; 루프 상태에서는 `2π` 주기로 점프 없이 연속 |
| | `outline_fill` | 윤곽선 채움 / 描边转实心 / Outline Fill | `OUTLINE` | `0.85s` | 전반부에서 고품질 벡터 윤곽선을 독립 렌더링하고(`animationAccent` 지원), 후반부에서 좌→우 클리핑으로 솔리드 채움을 채워 넣음 |
| **프로 전환** (`transition`) | `cross_slide` | 교차 슬라이드 / 交错滑切 / Cross Slide | `START` / `NEXT` | `0.80s` | `secondaryText`가 제공되면 전반부 주 문구가 좌측으로 슬라이드 아웃되고 후반부 보조 문구가 우측에서 슬라이드 인; 미제공 시 이중 레이어 잔상 교차 합치 연출 |
| | `slice_split` | 수평 분할 / 水平分割 / Slice Split | `SPLIT` | `0.75s` | 텍스트 중심선을 따라 상하 두 레이어로 분할되어 서로 마주보며 고속 결합, 중간에 `animationAccent` 레이저 섬광 절단선 동반 |
| | `width_morph` | 폭 변형 / 宽窄形变 / Width Morph | `MORPH` | `0.85s` | 기하 중심을 기준으로 `sx: 0.24→1.0 / sy: 1.62→1.0` 비등비 `ease_out_back` 탄성 복원 |

---

## 3. 핵심 모듈 구현 파이프라인

1. **코어 모델 및 `.room` 왕복 (`native/core/`)**:
   - [types.hpp](../../../../native/core/include/directcut/types.hpp)에서 `TextStyle`에 `animation`, `animation_duration`, `animation_loop`, `animation_accent`, `secondary_text` 및 `has_animation()`을 추가함;
   - [room_io.cpp](../../../../native/core/src/room_io.cpp)에서 camelCase(`animationDuration`/`animationLoop`/`animationAccent`/`secondaryText`) 희소 읽기/쓰기, 미지 필드 패스스루 화이트리스트, `Project::sanitize()`의 `[0.15, 5.0]` 길이 경계 클램핑을 구현함.
2. **래스터화 엔진 및 양자화 캐시 (`native/media/`)**:
   - [text_renderer.hpp](../../../../native/media/include/directcut/text_renderer.hpp) 및 [text_renderer.cpp](../../../../native/media/src/text_renderer.cpp): Windows 환경에서 GDI+ `GraphicsPath` 안티앨리어싱 벡터 경로로 12종 효과 전체를 렌더링하며, 공통 추출된 `pargb_bitmap_to_rgba()`와 ROI 프리멀티플라이드 2패스 박스 블러 `apply_separable_box_blur_roi_rgba()`($O(W_{\text{roi}} \times H_{\text{roi}})$, 블러 반경 무관)를 공유함; 비-Windows 플랫폼은 크로스 플랫폼 픽셀/벡터 폴백을 유지함;
   - `compute_text_animation_bucket()`은 비루프 정적 정상 상태에 대해 `-1`을 반환하고, 동적 전개 구간에서는 60Hz(`animation_loop=true` 시 120단계 정규화 주기)로 결정론적 캐시 키를 생성하여 [media_exporter.cpp](../../../../native/media/src/media_exporter.cpp)를 통해 `compute_text_cache_key()`로 전달, GPU 프레임 합성 및 NVENC/HEVC 내보내기를 구동함.
3. **MCP 프로토콜 계층 (`native/mcp/`)**:
   - [mcp_schemas.cpp](../../../../native/mcp/src/mcp_schemas.cpp), [mcp_engine.cpp](../../../../native/mcp/src/mcp_engine.cpp), [mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp), [mcp_tools_effects_export.cpp](../../../../native/mcp/src/mcp_tools_effects_export.cpp): `add_title` 직접 애니메이션 설정, `set_title_style(action="list_animations")`의 4개 카테고리 12개 항목 전체 카탈로그 반환, 잘못된 애니메이션 ID 입력 시 명확한 오류 안내를 지원하여 `get_project`에서 타이틀 스타일이 실시간으로 관측 가능하도록 보장함.
4. **데스크톱 UI 및 5탭 갤러리 (`apps/desktop/`)**:
   - [wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts)와 [project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts)로 프로세스 간 단일 카탈로그 진실 공급원(SSOT)과 `cloneClipDeep` 깊은 복사를 고정함;
   - [InspectorTextSolid.tsx](../../../../apps/desktop/src/renderer/src/components/InspectorTextSolid.tsx)에서 4그룹 `<optgroup>` 프리셋 드롭다운, 길이 슬라이더, 루프 토글, 강조 색상 피커 및 `cross_slide` 전환 문구 입력을 제공함;
   - [VisualGalleryModal.tsx](../../../../apps/desktop/src/renderer/src/components/VisualGalleryModal.tsx), [App.tsx](../../../../apps/desktop/src/renderer/src/App.tsx) 및 [theme.css](../../../../apps/desktop/src/renderer/src/styles/theme.css)에 5번째 탭 **텍스트 애니메이션 (12)**을 신설함. 각 카드는 C++ 애니메이션 곡선과 일치하는 CSS `@keyframes` 실시간 데모 스테이지를 내장하며, 4대 카테고리 필터링, 현재 타이틀 원클릭 적용 또는 재생 헤드 위 빈 트랙에 3초 애니메이션 타이틀 자동 삽입을 지원함.
