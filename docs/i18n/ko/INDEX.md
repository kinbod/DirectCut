> **언어 / Languages**: [English](../en/INDEX.md) · [简体中文](../../INDEX.md) · [日本語](../ja/INDEX.md) · **한국어**

# DirectCut 문서 총괄 색인 (`v2.3.0` · 6단계 + 현장 스마트 루프 + 멀티 Agent 크루 · 140/140 SSOT MCP)

> **브랜드 및 호환성 안내**: **`DirectCut v2.3.0`**은 AI 제작(**DirectStudio**), 차세대 스트리밍 캔버스 **`v2.5`**, 멀티 Agent 크루, 4K60 비선형 편집을 단일 앱(`@directcut/desktop`, `:47920` **140도구** / 5그룹 `edit[61]/studio[37]/media[12]/export[7]/system[23]` / 9 Resources / 14 호환 별칭 / `?compact=1` -54.2%)으로 통합하고, 타임라인 제자리 생성 편집(`#140 timeline_generative_edit`), 6차원 Take 랭커·자동 수정 Lint, Spend Desk 예산 차단·로컬 ETA 예측·쉬운 오류 해설을 추가했습니다(총 **137편** 문서). 외부 **Tela `v0.5.25+`** 엔진 관리(비번들). **통합 단일 파일 `.dcut` v2 컨테이너** 및 **`.room` / `.dstudio` 100% 양방향 무손실 호환**을 유지합니다. 작성자: **方知微 (Fang Zhiwei) (@superfang119)** · 저장소: `https://github.com/superfang-119/DirectCut`

---

## 1. 다국어 핵심 문서 바로가기 (`v2.0.0`)

### AI 에이전트 & 개발자 가이드
- **외부 AI 에이전트 빠른 참조 가이드**: [AI_AGENT_GUIDE.md](AI_AGENT_GUIDE.md) ([English](../../AI_AGENT_GUIDE.md) · [简体中文](../zh-CN/AI_AGENT_GUIDE.md) · [日本語](../ja/AI_AGENT_GUIDE.md))
- **01 · Windows 개발 및 빌드 가이드**: [guides/01-windows-dev-build-guide.md](guides/01-windows-dev-build-guide.md)
- **02 · AI 에이전트 MCP 연동 및 5대 커뮤니티 사례집**: [guides/02-ai-agent-mcp-cases-guide.md](guides/02-ai-agent-mcp-cases-guide.md)
- **03 · 크로스 플랫폼 서명 릴리스 및 3 OS CI 운영 매뉴얼**: [guides/03-cross-platform-release-ci-guide.md](guides/03-cross-platform-release-ci-guide.md)
- **04 · 외부 AI 에이전트 MCP 연동 및 실전 함정 회피 가이드**: [guides/04-mcp-83-tools-agent-guide.md](guides/04-mcp-83-tools-agent-guide.md)
- **05 · 무그린스크린 AI 인물 누끼 & 원클릭 글자 뒤배치 실전 가이드**: [guides/05-portrait-matte-text-behind-guide.md](guides/05-portrait-matte-text-behind-guide.md)
- **06 · 듀얼 리뷰 시각 2차 검수 루프 실전 가이드**: [guides/06-dual-review-visual-qa-guide.md](guides/06-dual-review-visual-qa-guide.md)

### 아키텍처 · 벤치마크 · 검증 보고서
- **v2.0.0 캔버스 `v2.5` 업그레이드 총괄 (중국어 원문)**: [31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md](../../总结/31-DirectCut-v2.0.0-对标OpenTV创作画布全量升级总结.md)
- **v2.0.0 차세대 캔버스 `v2.5` 아키텍처 설계 (중국어 원문)**: [17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md](../../模块设计/17-DirectCut-v2.0.0-对标OpenTV新一代流式创作画布架构设计.md)
- **v2.0.0 Tela `v0.5.25` & 풀스택 최적화 총괄 (중국어 원문)**: [30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md](../../总结/30-DirectCut-v2.0.0-Tela全量模型接入与全栈性能优化总结.md)
- **v2.0.0 UI 정밀화·종결 검수 보고서 (중국어 원문)**: [41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md](../../测试/41-DirectCut-v2.0.0-UI精修与功能闭环终验报告.md)
- **v2.0.0 단일 앱 통합 풀스택 검수 & 콜드 스타트 비교 보고서 (중국어 원문)**: [40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md](../../测试/40-DirectCut-v2.0.0-单应用大合并全栈验收与冷启动对比报告.md)
- **v2.0.0 DirectStudio 단일 앱 통합 엔지니어링 총괄 (중국어 원문)**: [25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md](../../总结/25-DirectCut-v2.0.0-DirectStudio单应用大合并工程总结.md)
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
- **서드파티 고지 · Tela 및 AI 모델 라이선스**: [THIRD_PARTY_NOTICES.ko.md](../../../THIRD_PARTY_NOTICES.ko.md)

---

## 2. 6대 엔지니어링 문서 분류 (`v2.0.0` 최신 품질 게이트)

> **검증된 `v2.2.0` 품질 게이트**: `139/139` SSOT MCP(`edit[61]/studio[36]/media[12]/export[7]/system[23]`) · `336/336` selftest · `55/55` studio · `107/107` unit · `113/113` MCP E2E · `40/40` CDP UI E2E (상세: [43번 보고서](../../测试/43-DirectCut-v2.2.0-多Agent剧组指挥舱与单卡GPU串行锁验收报告.md))

> **역사 아카이브 언어 안내**: 상세 설계서 및 마일스톤 원본([`../../需求/`](../../需求/INDEX.md), [`../../计划/`](../../计划/INDEX.md), [`../../模块设计/`](../../模块设计/INDEX.md), [`../../测试/`](../../测试/INDEX.md), [`../../总结/`](../../总结/INDEX.md))은 **총 133편** 모두 간체 중국어 원본으로 보관됩니다.

| 분류 | 담당 영역 | 색인 진입점 | 현재 상태 |
|---|---|---|---|
| **요구사항 (`需求`)** | 제품 규격, `.room`/`.dcut`/`.dstudio` 호환 규약, MCP 규약, 93파일 대조, DirectStudio 규격 | [docs/需求/INDEX.md](../../需求/INDEX.md) | **15편** (완료) |
| **계획 (`计划`)** | Phase 0–5, Wave 4–7, DirectStudio 이력, `v2.0.0` 통합, `v2.1.0`(`15`) · `v2.2.0`(`16`) | [docs/计划/INDEX.md](../../计划/INDEX.md) | **16편** (완료 · `v2.2.0`) |
| **모듈 설계 (`模块设计`)** | 코어 엔진, WGSL/FFmpeg/오디오, DirectML/SSOT, 캔버스 `v2.5`, `18` 듀얼 트랙, `19` 멀티 Agent & GPU 락 | [docs/模块设计/INDEX.md](../../模块设计/INDEX.md) | **20편** 아카이브 완료 |
| **테스트 (`测试`)** | 셀프테스트, 벤치마크, DirectStudio E2E, `40–42` & `43` `v2.2.0` 139도구 보고서 | [docs/测试/INDEX.md](../../测试/INDEX.md) | **43편** — `v2.2.0` 검증 완료 |
| **요약 (`总结`)** | Phase 0부터 캔버스 `v2.5`(`31`) · `v2.1.0`(`32`) · `v2.2.0`(`33`)까지 | [docs/总结/INDEX.md](../../总结/INDEX.md) | **33편** 아카이브 완료 |
| **교육 (`培训`)** | Windows 빌드, 사례집, 3 OS CI, MCP 연동, 인물 누끼, 듀얼 리뷰 | [docs/培训/INDEX.md](../../培训/INDEX.md) | **6편** 완비 (`01`–`06` · 4개 언어 제공) |
