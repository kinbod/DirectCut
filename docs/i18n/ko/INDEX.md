> **언어 / Languages**: [English](../en/INDEX.md) · [简体中文](../../INDEX.md) · [日本語](../ja/INDEX.md) · **한국어**

# DirectCut 문서 총괄 색인 (`v1.2.0` · 83/83 전체 소프트웨어 MCP, AI 인물 누끼 & 글자 뒤배치, 듀얼 리뷰 시각 검수, 12종 프로 텍스트 애니메이션 & 4단계 심층 최적화)

> **브랜드 및 호환성 안내**: 본 프로젝트는 저장소 전체 리브랜딩을 거쳐 **`DirectCut`**으로 정식 출시되었습니다(네이티브 바이너리 `directcut-cli` / `directcut_core.node`, 데스크톱 패키지 `@directcut/desktop`, Windows 실행 스크립트 `start-directcut.bat`). **기존 `.room` 프로젝트 포맷과 100% 양방향 무손실 호환성을 유지하면서 전용 `.dcut` 확장자도 지원합니다.** 저장소 주소: `https://github.com/superfang-119/DirectCut`

---

## 1. 다국어 핵심 문서 바로가기 (`v1.2.0`)

### AI 에이전트 & 개발자 가이드
- **외부 AI 에이전트 빠른 참조 가이드**: [AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) ([English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md))
- **01 · Windows 개발 및 빌드 가이드**: [guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI 에이전트 MCP 연동 및 5대 커뮤니티 사례집**: [guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · 크로스 플랫폼 서명 릴리스 및 3 OS CI 운영 매뉴얼**: [guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · 외부 AI 에이전트 83도구 MCP 연동 및 실전 함정 회피 가이드**: [guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · 무그린스크린 AI 인물 누끼 & 원클릭 글자 뒤배치 실전 가이드**: [guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · 듀얼 리뷰 시각 2차 검수 루프 실전 가이드**: [guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### 아키텍처 · 벤치마크 · 검증 보고서
- **01 · 4단계 심층 엔지니어링 최적화 총괄 보고서**: [reports/01-four-phase-engineering-summary.md](reports/01-four-phase-engineering-summary.md)
- **02 · 12종 프로 텍스트 애니메이션 엔진 및 MCP 아키텍처 설계**: [reports/02-12-pro-text-animations-architecture.md](reports/02-12-pro-text-animations-architecture.md)
- **03 · 시스템 암묵적 불변량 형식 증명 및 속성 테스트 보고서**: [reports/03-formal-invariants-and-property-tests.md](reports/03-formal-invariants-and-property-tests.md)
- **04 · 핫패스 극한 가속 실측 벤치마크 보고서**: [reports/04-hotpath-performance-benchmarks.md](reports/04-hotpath-performance-benchmarks.md)
- **05 · 12종 프로 텍스트 애니메이션 듀얼 트랙 검증 및 1080p60 실기 검수 보고서**: [reports/05-12-pro-text-animations-verification.md](reports/05-12-pro-text-animations-verification.md)
- **06 · AI 인물 누끼 및 글자 뒤배치 실기 벤치마크 보고서**: [reports/06-portrait-matte-benchmark-report.md](reports/06-portrait-matte-benchmark-report.md)
- **07 · 듀얼 리뷰 시각 검수 루프 실측 검수 보고서**: [reports/07-dual-review-qa-verification-report.md](reports/07-dual-review-qa-verification-report.md)

### 샘플 · 거버넌스 · 라이선스 (저장소 루트)
- **내장 데모 미디어 및 5대 커뮤니티 사례집**: [samples/INDEX.md](samples/INDEX.md)
- **프로젝트 소개 (`README`)**: [README.ko.md](../../../README.ko.md)
- **기여 가이드**: [CONTRIBUTING.ko.md](../../../CONTRIBUTING.ko.md)
- **상업용 · 듀얼 라이선스**: [COMMERCIAL_LICENSE.ko.md](../../../COMMERCIAL_LICENSE.ko.md) · [LICENSE (GPL-3.0-or-later)](../../../LICENSE)
- **기여자 라이선스 동의서 (CLA)**: [CLA.ko.md](../../../CLA.ko.md)
- **상표권 정책**: [TRADEMARKS.ko.md](../../../TRADEMARKS.ko.md)
- **서드파티 고지 및 AI 모델 라이선스**: [THIRD_PARTY_NOTICES.ko.md](../../../THIRD_PARTY_NOTICES.ko.md)

---

## 2. 6대 엔지니어링 문서 분류 (`v1.2.0` 최신 품질 게이트)

> **검증된 `v1.2.0` 듀얼 트랙 품질 게이트**: `selftest` **276/276** · `test:unit` **60/60** · `test:mcp:full` **88/88 (`called=83/83 missing=none`)** · `test:ui` **14/14**

> **역사 아카이브 언어 안내**: 초기 내부 소스코드 대조 기록 및 Phase 0–v2.0 역사적 아카이브([`../../需求/`](../../需求/INDEX.md), [`../../计划/`](../../计划/INDEX.md), [`../../模块设计/`](../../模块设计/INDEX.md), [`../../测试/`](../../测试/INDEX.md), [`../../总结/`](../../总结/INDEX.md))는 원형 보존을 위해 간체 중국어 원본 그대로 유지됩니다.

| 분류 | 담당 영역 | 색인 진입점 | 현재 상태 |
|---|---|---|---|
| **요구사항 (`需求`)** | 제품 규격, `.room`/`.dcut` 호환 규약, 전체 소프트웨어 MCP 규약 & 103 IPC 매핑, 단축키/IME 규격, 93개 파일 6차 대조 및 클린룸 로드맵 | [docs/需求/INDEX.md](../../需求/INDEX.md) | **11편** 아카이브 완료(`04`–`09` 6차 대조, `10` MCP 103 IPC 검증, `11` 클린룸 로드맵 포함, **`83/83` MCP** 확장 완료) |
| **계획 (`计划`)** | Windows 우선 총괄 로드맵, 단계별 마일스톤 및 작업 분해 | [docs/计划/INDEX.md](../../计划/INDEX.md) | **8편** 계획 아카이브(**Phase 0–5 (`v1.0.0`), `v1.1.0`, `v1.2.0` 로드맵 모두 완료·보관**) |
| **모듈 설계 (`模块设计`)** | 전체 아키텍처, Electron 제로카피, C++20 NLE 상태 머신, `wgpu-native` WGSL, 오디오, MCP, FFmpeg 9.1 파이프라인 & 12종 텍스트 애니메이션 엔진 | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **9편의 핵심 설계 문서** 아카이브 완료(`08` 12종 프로 텍스트 애니메이션 설계 및 `FFmpeg` 네이티브 파이프라인 설계 포함) |
| **테스트 (`测试`)** | 헤드리스 `--selftest`, 단위 테스트, 컬러 카드 & 10-bit HLG/PQ, 4K60+ 부하 테스트, 83/83 듀얼 모드 MCP E2E, 형식 증명, 인물 누끼, 듀얼 리뷰 & CDP UI 검수 | [docs/测试/INDEX.md](../../测试/INDEX.md) | **`v1.2.0` 전 게이트 올 그린**: `selftest 276/276` · `test:unit 60/60` · `test:mcp:full 88/88 (83/83)` · `test:ui 14/14` (DirectCut 테스트 보고서 **25편**, `26` 인물 누끼 & `27` 듀얼 리뷰 보고서 포함) |
| **요약 (`总结`)** | 단계별 회고, 극한 성능 최적화, 격차 해소, 4단계 심층 최적화, `v1.0.0–v1.2.0` 릴리스 및 12종 텍스트 애니메이션 납품 요약 | [docs/总结/INDEX.md](../../总结/INDEX.md) | Phase 0–5부터 **4단계 심층 최적화 총괄** · **12종 프로 텍스트 애니메이션 검수 요약**까지 **21편** 아카이브 완료 |
| **교육 (`培训`)** | Windows 빌드, 5대 커뮤니티 사례집, 3 OS CI 운영, 83도구 MCP 연동 함정 회피, 인물 누끼 & 글자 뒤배치, 듀얼 리뷰 시각 검수 가이드 | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6편** 완비(`01`–`06` 모두 `guides/` 아래 4개 언어로 제공) |
