> **언어 / Languages**: [English](../../en/guides/05-portrait-matte-text-behind-guide.md) · [简体中文](../../../培训/05-DirectCut-无绿幕AI人像抠像与一键字在人后实战案例.md) · [日本語](../../ja/guides/05-portrait-matte-text-behind-guide.md) · **한국어**

# 05 · DirectCut 그린스크린 없는 AI 인물 누끼 & 원클릭 '인물 뒤 텍스트' 실전 사례 매뉴얼

> 적용 버전: DirectCut `v1.0.0+` (Commit `001a97c` 이상) · 기반 엔진: `MODNet Portrait Matting (ONNX, Apache-2.0)` + 순수 C++20 고속 가이디드 필터 오프라인 폴백 + `wgpu-native` WGSL 샌드위치 컴포지터

![DirectCut 그린스크린 없는 AI 인물 누끼 및 원클릭 인물 뒤 텍스트 실전 효과 4컷](../../../assets/portrait-matte-showcase.jpg)

---

## 1. 기능 개요 및 듀얼 엔진 아키텍처

기존 편집 소프트웨어에서 대형 타이틀을 '인물 뒤'에 배치하려면 그린스크린 촬영과 전경 레이어 수동 복제 및 마스크 중첩이 필요했고, 텍스트 타이밍을 수정하거나 `Auto-Reframe` 세로 재배치를 켜면 위치가 쉽게 어긋났습니다. DirectCut은 **AI 인물 매팅(`portrait_matte`)**을 네이티브로 내장했습니다:

1. **즉시 사용 가능한 2가지 모드**:
   - **순수 누끼 배경 교체(`mode: "cutout"`)**: 복잡한 자연 배경을 자동으로 제거해 인물을 하위 트랙(해변 실사 배경, 스튜디오, 단색/블러 배경 등) 위로 바로 투과 합성합니다.
   - **원클릭 '인물 뒤 텍스트'(`mode: "text_behind"`)**: **인물 트랙을 수동으로 복제할 필요가 전혀 없습니다**. 단일 비디오/이미지 클립에서 `text_behind`만 켜면 렌더러가 동일 프레임에서 4층 물리 샌드위치 구조를 자동 구성합니다:
     ```text
     [Layer 4 최상단] CaptionTrack 음성 자막 (항상 최상위 레이어에 위치해 대사 자막이 인물에 가려지지 않도록 보장)
     [Layer 3 전경]   AI로 추출한 인물 전경 Matte 레이어 (배경 그림자와 박스를 자동 분리)
     [Layer 2 중경]   상위 비디오 트랙에 올린 대형 타이틀 / 12종 프로 텍스트 애니메이션
     [Layer 1 배경]   원본 실사 배경 프레임
     ```
     해당 클립 위에 겹치는 `Text` 클립이 없으면 엔진이 자동으로 매팅을 건너뛰어 오버헤드 제로 패스스루 렌더링을 수행합니다.
2. **이중 추론 전략(Apache-2.0 준수, 가중치 미포함 배포)**:
   - **주력 신경망 모드(`modnet_onnx`)**: 앱 내에서 9번째 내장 오픈소스 모델 **`onnx-modnet-portrait`**(`MODNet Portrait Matting ONNX`, `25,888,640 B ≈ 24.7 MB`, `Apache-2.0` 라이선스)를 온디맨드로 다운로드할 수 있으며, 로컬 `ONNX Runtime (C API v28)` 추론으로 머리카락 가닥과 복잡한 자연광 역광 장면에서도 결함 없는 매팅을 구현합니다.
   - **의존성 제로 오프라인 폴백(`builtin_portrait_cv`)**: 모델 미다운로드 또는 오프라인 환경에서는 순수 C++20 구현(가장자리 배경 샘플링 + BT.601 YCbCr 피부색 우도 + 타원 중심 사전 확률 + Fast Guided Filter 고속 가이디드 필터)으로 자동 전환되어 단색이나 고대비 배경의 응급 프리뷰에 적합합니다.
3. **64슬롯 LRU 프레임 단위 캐시**: 동일한 콘텐츠 지문과 매팅 파라미터를 가진 정지/중복 프레임에 대한 재접근 시 캐시에 즉시 적중합니다(1080p `get_frame` 실측 `117–276 ms`에서 `15–21 ms`로 단축). 모델 전환 시 이전 캐시는 원자적으로 무효화됩니다.

---

## 2. 준비: `MODNet` 모델 온디맨드 다운로드(권장, 단 25MB)

> **오픈소스 준수 안내**: DirectCut 설치 패키지 자체에는 어떠한 AI 모델 가중치도 포함되지 않습니다. `onnx-modnet-portrait`는 사용자가 필요 시 `%LOCALAPPDATA%\DirectCut\Models\`로 로컬 다운로드하며 업스트림 `Apache-2.0` 라이선스를 독립적으로 따릅니다.

- **데스크톱 앱**: 우측 상단 **설정(Settings) → 모델 관리(Models)**를 열고 **'MODNet 인물 누끼(`onnx-modnet-portrait`)'**를 찾아 **다운로드 및 활성화**를 클릭합니다(중국 본토 네트워크 환경에서는 `hf-mirror` 미러 전환 가능).
- **AI Agent / MCP 원클릭 다운로드 및 활성화**:
  ```json
  {
    "name": "model_manager",
    "arguments": {
      "action": "download",
      "model_id": "onnx-modnet-portrait",
      "activate": true
    }
  }
  ```

---

## 3. 데스크톱 4단계 실전 가이드(실제 2K 자연광 스튜디오 소스 예시)

### 시나리오 A: 원클릭 '인물 뒤 텍스트' + 12종 텍스트 애니메이션 + 최상단 자막

1. **소스 가져오기 및 바닥 배치**: 그린스크린 없는 자연광 실사 인물 영상을 `V1` 트랙(`0.0s–4.0s`)에 올립니다.
2. **'인물 뒤 텍스트' 켜기**: `V1` 인물 클립을 선택하고 우측 **효과(Effects) 인스펙터 → AI 인물 누끼(Portrait Matte)**를 엽니다:
   - 스위치를 켜고 모드를 **인물 뒤 텍스트(Text Behind Person)**로 선택;
   - 기본 권장 파라미터: `임계값 Threshold = 50`, `페더 Feather = 8`, `경계 축소/확장 Erode = 0`.
3. **뒤쪽 대형 텍스트와 애니메이션 중첩**: `V2` 트랙의 동일 시간대에 대형 타이틀 `"DIRECTCUT"`을 추가하고(권장 글자 크기 `220–260`, `#FFD61F` 같은 고대비 색상, 글자가 어깨·목과 양쪽 귀 뒤를 가로지르도록 세로 위치 `y = 0.44` 설정), 원하는 **12종 텍스트 애니메이션**(예: `blur_reveal` 블러 페이드인)을 추가하면 글자가 인물 뒤에서 부드럽게 떠오릅니다.
4. **음성/내레이션 자막 추가**: 최상단 자막 트랙에 `.srt`를 가져오거나 음성 자막 변환을 실행합니다. `CaptionTrack`은 엄격히 인물 전경 레이어 위에 합성되므로 하단 대사 자막이 옷깃이나 팔에 가려지지 않고 항상 맨 앞에 선명하게 표시됩니다.

### 시나리오 B: 그린스크린 없는 인물 누끼 배경 교체(`cutout`)

1. 교체할 새 배경(예: 햇살 비치는 해변 테라스 클린 플레이트)을 `V1` 트랙에 배치;
2. 실사 인물 소스를 위쪽 `V2` 트랙에 배치;
3. `V2` 인물 클립을 선택해 **효과 → AI 인물 누끼**를 켜고 **순수 누끼(Cutout)**로 전환;
4. 새 배경과 기존 배경의 명암 차가 커서 인물 외곽선에 미세한 기존 배경 테두리가 남는다면 **축소(Erode)**를 `+2 ~ +6`, **페더(Feather)**를 `5 ~ 8`로 조절해 자연스럽게 합성합니다.

---

## 4. AI Agent(MCP) 완전 자동화 시나리오(3막 구성 1080p60 쇼케이스)

`DirectCut` HTTP MCP(기본 `http://127.0.0.1:47920/mcp` 또는 헤드리스 서비스 `directcut-cli --mcp-serve --port 47935`)에 연결된 모든 에이전트는 이번 실측 3막 완성본(`0–3s` 원본 표시 → `3–7s` 인물 뒤 텍스트 → `7–10.5s` 그린스크린 없는 해변 배경 교체)을 그대로 재현할 수 있습니다:

```jsonc
// 1. 1080p60 프로젝트 생성 및 V2/V3 비디오 트랙 추가
{ "tool": "new_project", "arguments": { "title": "Portrait_Matte_Case.dcut", "width": 1920, "height": 1080, "fps": 60 } }
{ "tool": "add_track", "arguments": { "kind": "video" } }
{ "tool": "add_track", "arguments": { "kind": "video" } }

// 2. 자연광 인물과 실사 배경 가져오기
{ "tool": "import_media", "arguments": { "paths": ["D:/assets/portrait_creator_studio.png", "D:/assets/bg_sunlit_coast_studio.png"] } }

// 3. 제1막(0.0–3.0s): 그린스크린 없는 원본 + 좌측 상단 배지
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 0.0, "duration": 3.0 } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 0.2, "duration": 2.6, "text": "ORIGINAL · 그린스크린 없는 실사 원본", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.24, "y": 0.12 } }

// 4. 제2막(3.0–7.0s): V1에 text_behind 활성화 + V2에 blur_reveal 대형 텍스트 배치
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V1", "start": 3.0, "duration": 4.0 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT2_CLIP_ID>", "portrait_matte": { "on": true, "mode": "text_behind", "threshold": 50, "feather": 8, "erode": 0 } } }
{ "tool": "add_title", "arguments": { "track": "V2", "start": 3.1, "duration": 3.8, "text": "DIRECTCUT", "size": 240, "bold": true, "color": "#FFD61F", "x": 0.5, "y": 0.44, "animation": "blur_reveal", "animation_duration": 0.85 } }

// 5. 제3막(7.0–10.5s): V1에 해변 배경 + V2 인물에 cutout 적용 + V3에 slice_split 타이틀
{ "tool": "add_clip", "arguments": { "asset_id": "<BG_ID>", "track": "V1", "start": 7.0, "duration": 3.5 } }
{ "tool": "add_clip", "arguments": { "asset_id": "<PORTRAIT_ID>", "track": "V2", "start": 7.0, "duration": 3.5 } }
{ "tool": "set_effects", "arguments": { "clip_id": "<ACT3_CLIP_ID>", "portrait_matte": { "on": true, "mode": "cutout", "threshold": 50, "feather": 8, "erode": 2 } } }
{ "tool": "add_title", "arguments": { "track": "V3", "start": 7.15, "duration": 3.2, "text": "CUTOUT · MODNet ONNX", "size": 46, "bold": true, "color": "#FFFFFF", "x": 0.22, "y": 0.12, "animation": "slice_split", "animation_duration": 0.7, "animation_accent": "#FFD61F" } }

// 6. 최상단 자막 가져오기 (모든 전경 인물 위에 자동 배치)
{ "tool": "import_export_captions", "arguments": { "action": "import", "path": "D:/assets/showcase.srt", "format": "srt" } }
{ "tool": "set_captions", "arguments": { "size": 46, "position": 0.86, "preset": "bold_outline" } }

// 7. 시각 샘플 점검, 상태 점검, 이중 프로젝트 저장 및 1080p60 NVENC 내보내기
{ "tool": "get_frame", "arguments": { "time": 5.0 } }
{ "tool": "project_health_check", "arguments": {} }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.dcut" } }
{ "tool": "save_project", "arguments": { "path": "D:/out/portrait_matte_case.room" } }
{ "tool": "export", "arguments": { "format": "mp4", "height": 1080, "codec": "h264", "quality": "high", "include_audio": false, "output_path": "D:/out/portrait_matte_showcase_1080p60.mp4", "wait": true } }
```

---

## 5. 파라미터 튜닝 비법 및 주의사항 체크리스트

| 파라미터 / 시나리오 | 값 범위 | 실전 조언 및 주의사항 |
|---|---|---|
| `threshold`(임계값) | `0..100` (기본 `50`) | 전경 신뢰도 분기점을 제어합니다. 저조도나 복잡한 배경에서는 `42–48`로 살짝 낮춰 잔머리를 보존하고, 배경 잡물이 전경에 섞여 들어오면 `52–58`로 높이세요. |
| `feather`(페더) | `0..100` (기본 `8`) | 경계 부드러움 픽셀 대역. `5–10` 권장. 대형 `text_behind` 작업 시 가벼운 페더(`6–8`)를 주면 어깨와 글자 경계가 매우 자연스러워집니다. |
| `erode`(축소/확장) | `-50..50` (기본 `0`) | **양수는 안쪽으로 축소**, **음수는 바깥쪽으로 확장**. 밝은 배경을 어두운 야경으로 바꿀 때는 `erode = 2..5`로 밝은 테두리를 제거하고, 극세 모발 보존 시 `-2..0`을 사용하세요. |
| 지원 클립 유형 | `Video` / `Image` 전용 | 순수 오디오(`Audio`) 클립에 `set_effects`로 `portrait_matte`를 켜면 검증 오류로 거부됩니다. 속성 붙여넣기(`copy_attributes`) 역시 비호환 클립을 건너뜁니다. |
| 복잡 실사 권장 엔진 | `modnet_onnx` 우선 | 넓은 유리창 반사, 피부색과 비슷한 의상, 복잡한 책장 등이 있는 실제 장면에서는 오프라인 `builtin_portrait_cv`가 색상/엣지 휴리스틱에 의존해 누락이 생길 수 있으므로 반드시 `onnx-modnet-portrait`를 활성화하세요. |
| 트랙과 텍스트 위치 관계 | `V(text) > V(person)` | `text_behind` 사용 시 텍스트 클립은 반드시 매팅을 켠 인물 클립의 **상위 트랙**(예: 인물 `V1`, 대형 글자 `V2`)에 배치해야 합니다. 글자가 너무 작아 배경 빈 공간 안에만 숨으면 '인물 뒤를 지나는' 깊이감이 사라지므로 어깨나 머리 윤곽을 가로지르는 대형 배치를 권장합니다. |
| 헤드리스 CLI 상시 유지 | `stdin` 파이프 | 외부 스크립트에서 `directcut-cli --mcp-serve --port <P>`를 호출할 때는 `stdin`을 `pipe` 상태로 유지하세요(메인 스레드가 `quit`/`exit` 또는 EOF 전까지 표준 입력을 대기합니다). |
