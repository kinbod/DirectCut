> **언어 / Languages**: [English](../../en/reports/05-12-pro-text-animations-verification.md) · [简体中文](../../../测试/23-DirectCut-12种专业文字动效双轨自测与1080p60实拍验收报告.md) · [日本語](../../ja/reports/05-12-pro-text-animations-verification.md) · **한국어**

# 23 · DirectCut 12종 프로 텍스트 애니메이션 듀얼 트랙 자체 테스트 및 1080p60 실사 검증 보고서

> 대상 버전: DirectCut `v1.0.0` + Commit `86b2e27` · 검증 하드웨어: `Windows 11 x64 / NVIDIA RTX PRO 6000 Blackwell Workstation Edition [Vulkan / D3D11VA / NVENC]`

---

## 1. 전체 파이프라인 듀얼 트랙 게이트 요약

| 번호 | 자체 테스트 게이트 | 실행 명령 | 실측 결과 | 신규 텍스트 애니메이션 전용 커버리지 |
|---:|---|---|---|---|
| 1 | **C++20 CLI + Node Addon 직렬 빌드** | `cmake --build ... directcut-cli` & `pnpm build:addon` | **0 error** | Windows GDI+, `media_exporter`, `mcp` 및 N-API 애드온 전체 빌드 통과 |
| 2 | **C++20 네이티브 헤드리스 자체 테스트** | `pnpm selftest` | **274 passed, 0 failed (`SELFTEST OK`)** | `TEXT_ANIM.registry_12_presets_and_validation`, `TEXT_ANIM.all_12_presets_pixel_motion_and_bucket_settle`, `TEXT_ANIM.room_roundtrip_and_gpu_composite_diff` 추가 |
| 3 | **데스크톱 단위 테스트 / TS 타입 / 빌드** | `pnpm test:unit && pnpm typecheck && pnpm build` | **60 passed, 0 failed** (24 suites) · **0 TS errors** | 12개 프리셋 4×3 카탈로그 고정, `cloneClipDeep` 및 `.room` 정규화 단위 테스트 추가 |
| 4 | **실제 HTTP MCP E2E 전체 기능 게이트** | `pnpm test:mcp` | **83 passed, 0 failed (`called=83/83 missing=none`)** | `TEXT_ANIM.12_pro_text_animations_and_frame_diff` 추가 (`list_animations` + `add_title` + `get_frame` 전후 프레임 바이트 차이 + `set_title_style`) |
| 5 | **Electron CDP 클릭 레벨 UI 자동화** | `pnpm test:ui` | **14 passed, 0 failed (`exceptions=0, consoleErrors=0`)** | 섹션 10을 5개 탭 갤러리(`fx=18, transitions=16, looks=14, layouts=8, text_anim=12`)로 확장하고 `mask_reveal` 카드 실제 클릭 검증 |

---

## 2. 네이티브 픽셀 및 `.room` 회귀 핵심 단언(Assertion) 상세

1. **전체 12종 프리셋 모션 전개 및 정적 수렴 (`TEXT_ANIM.all_12_presets_pixel_motion_and_bucket_settle`)**:
   - `480×270` 캔버스에서 `t = 0.22s`(애니메이션 전개 구간)와 `t = 1.25s`(`animationDuration = 0.80s` 이후 정적 유지 구간)를 각각 비교한 결과, **12 / 12** 전체 프리셋이 유의미한 절대 픽셀 차이(`diff > 8000`)와 최종 비어 있지 않은 전경 조건을 충족했으며, `compute_text_animation_bucket()`은 `0.22s`에서 음이 아닌 동적 버킷 번호를 반환하고 `1.25s`에서 정확히 `-1`로 수렴했습니다.
2. **`.room` 무오염 왕복 직렬화 및 GPU 합성 실측값 (`TEXT_ANIM.room_roundtrip_and_gpu_composite_diff`)**:
   - 애니메이션이 비활성화된 기존 `ClipKind::Text`는 직렬화 후 `"animation"` 및 `"animationDuration"` 키를 포함하지 않음(`clean=1`);
   - 5개 필드를 모두 포함한 애니메이션 타이틀의 `.room` 왕복은 무손실로 유지됨(`rt=1`);
   - `render_project_frame()`를 통해 `wgpu-native` WGSL로 합성한 `slice_split`의 `0.18s`와 `1.25s` 간 프레임 픽셀 총 차이는 `comp_diff = 325,213`을 기록했습니다.

---

## 3. 1080p60 Showcase 완성본 내보내기 및 육안 검증

격리된 포트의 `directcut-cli.exe --mcp-serve`를 통해 2.0s 컷 13개(앞선 12개 컷은 4개 카테고리의 12종 애니메이션 전체 시연 + 13번째 컷은 중문 타이포그래피 `DirectCut 专业文字动效`)를 전 과정 자동 편성하고, `h264_nvenc`(`high`)으로 `1920×1080 @ 60fps` 완성본을 내보냈습니다.

- **내보내기 효율 및 인코딩 사양**: `26.000000s`(1,560프레임) 소요 시간 단 **`7.58s`**; `ffprobe` 실측 `h264 / yuv420p / 1920x1080 / 60 fps / 5,193,802 bytes (1.60 Mbps)`.
- **단일 패스 자동 QA (`verify_export_qa`)**: `black_frames = 0`, `edge_safe_violations = 0`; 후반부에서 가독성 확보를 위해 의도적으로 유지한 정적 체류 구간으로 인해 발생한 4건의 `FREEZE_FRAMES` 알림은 모두 프리셋 타이밍 설계와 일치합니다(`animation_loop = true`를 켠 `wave_motion`은 정지 없이 지속 리듬 유지).
- **12분할 그리드 및 중문 혼용 프레임 육안 검증**:
  - 전체 그리드 이미지([text-animations-12-grid.jpg](../../../assets/text-animations-12-grid.jpg) 참조)와 중문 프레임 모두 직접 시각 검수를 완료했습니다. `blur_reveal`의 보케 전환에는 검은 후광 경계가 없고, `highlight_underline`의 둥근 황금색 강조 바 비율이 정확하며, `outline_fill`은 스카이 시안 외곽선에서 순백 솔리드 채우기로 날카롭게 전환되고, `slice_split`은 마젠타 미광 중심선을 동반한 상하 어긋남 분할이 깔끔하며, `cross_slide`의 메인/서브 문구 전환이 매끄럽고, 중문 `Microsoft YaHei UI` 혼용 조판도 계단 현상 없이 선명하게 렌더링되었습니다.
