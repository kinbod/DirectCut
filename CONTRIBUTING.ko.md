> **언어 / Languages**: [English](CONTRIBUTING.md) · [简体中文](CONTRIBUTING.zh-CN.md) · [日本語](CONTRIBUTING.ja.md) · **한국어**

# DirectCut 기여 가이드

**DirectCut** *(저장소: `https://github.com/superfang-119/DirectCut`)* 에 기여해 주셔서 감사합니다!

## 핵심 엔지니어링 원칙

1. **KISS 및 단일 진실 공급원(Single Source of Truth)**: 미리보기, 스크럽 합성, 내보내기, 그리고 헤드리스 `--selftest`는 완전히 동일한 C++20 코어 모델(`namespace directcut`, `include/directcut/`), WGSL 셰이더 및 DSP 연산을 공유해야 합니다.
2. **제로 카피(Zero-Copy) 핫 패스 및 Electron V8 Memory Cage 안전성**: 원시 4K 비디오 픽셀이나 60Hz 미터/재생 헤드 업데이트를 JSON IPC로 전송하지 마십시오. Dual-Slot Staging Ring, 락 프리 OS `SharedFrameRing` 및 WebGL2 Dual-PBO 파이프라인을 사용하십시오(안전하지 않은 V8 External Buffers 사용은 엄격히 금지됩니다).
3. **100% `.room` 양방향 호환성 + `.dcut` 지원**: 모든 스키마 또는 타임라인 확장은 표준 `.room` 프로젝트 및 네이티브 `.dcut` 파일과 무손실 호환성을 유지해야 합니다.
4. **이중 라이선스 및 종속성 준수(`GPL-3.0-or-later OR Commercial`)**: DirectCut에 번들로 포함되는 모든 종속성은 당사의 **`GPL-3.0-or-later OR Commercial`** 이중 라이선스와 호환되어야 합니다(MIT / BSD / Apache-2.0 / SIL OFL 또는 FFmpeg 9.1과 같은 동적 링크 GNU LGPL v3.0 허용). 사전 명시적 승인 없이 호환되지 않는 코드나 `CC-BY-NC` 모델 가중치를 설치 패키지에 도입하지 마십시오. PR 제출 시 [CLA.md](CLA.md)에 동의해야 합니다.
5. **100% 전체 소프트웨어 MCP 및 자체 테스트 게이트**: 사용자에게 표시되는 모든 기능은 `83/83` MCP 제어 평면을 통해 깔끔하게 노출되어야 하며, `directcut-cli --selftest` 및 `scripts/mcp-e2e-selftest.mjs`에 회귀 어설션이 포함되어야 합니다.

## 작업 흐름

1. 저장소를 포크(Fork)하고 기능 브랜치(`feat/...` 또는 `fix/...`)를 생성합니다.
2. 마일스톤을 완료하거나 추가할 때마다 `docs/` 하위의 문서 색인을 최신 상태로 유지합니다.
3. 커밋 전 검증을 실행합니다:
   ```powershell
   pnpm build:native
   pnpm build:addon
   pnpm selftest
   pnpm --filter @directcut/desktop test:unit
   pnpm --filter @directcut/desktop typecheck
   pnpm --filter @directcut/desktop build
   pnpm test:mcp
   pnpm test:ui
   ```
4. 변경 사항에 대한 명확한 요약 및 테스트 증빙을 포함하여 Pull Request를 제출합니다.
