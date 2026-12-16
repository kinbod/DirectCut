> **언어 / Languages**: [English](../../en/guides/06-dual-review-visual-qa-guide.md) · [简体中文](../../../培训/06-DirectCut-双工视觉二审闭环实战指南.md) · [日本語](../../ja/guides/06-dual-review-visual-qa-guide.md) · **한국어**

# DirectCut 듀얼 리뷰 시각 2차 검수 클로즈드 루프 실전 가이드(`v1.1.0+`)

> **작성자**: 방지원(DirectCut Project)  
> **적용 도구**: `#75 verify_export_qa` · `#76 view_contact_sheet` · `#41 draft_session` · `#44 batch_edit`

AI 자동 편집 워크플로우에서 초편집(Rough Cut)을 맡는 디렉터 에이전트는 흔히 "클립이 트랙에 올라갔는가, 대사가 이어지는가"에만 집중하기 때문에 **단일 카메라 앵글이 4.2초 이상 머무름(단조로운 리듬)**, **국소 하이라이트 과다 노출(날아감)**, **하단 자막 세로 위치가 컷 사이에서 위아래로 튐** 등 "겉보기에 편집은 끝났지만 완성본 퀄리티가 떨어지는" 문제를 놓치기 쉽습니다.

DirectCut은 **'기계 정량 건강검진 + 고밀도 시트 시각 2차 검수 + `?draft=` 샌드박스 핀포인트 보수'**를 중심으로 **듀얼 리뷰 클로즈드 루프(Dual-Review Loop)**를 구축하여, '초편집 제작 모델'과 '독립 시각 검수 모델'의 역할을 분리하고 객관적 데이터에 기반해 완성본을 다듬도록 설계되었습니다.

---

## 1. 클로즈드 루프 아키텍처 전체 개요

```text
초편집 디렉터가 시사본 내보내기 (export)
   │
   ▼
[기계 정량 검진] #75 verify_export_qa (단일 패스 FFmpeg + BS.1770-4)
   ├─ 블랙 프레임 / 프리즈 프레임 / >4.2s 단조 정지 샷 / 과다 노출 / 자막 Y 튐 / 무음 / 클리핑
   └─ 구조화된 repair_patches[] 자동 생성 (time, suggested_tool, arguments_hint 포함)
   │
   ▼
[고밀도 시트 전개] #76 view_contact_sheet (review_36 / review_108)
   └─ source="file" 완성본 직접 스캔 지원, 6×6 자동 페이지 분할로 review_sheet_01.jpg..NN.jpg 저장
   │
   ▼
[독립 시각 2차 검수] 외부 비전 모델 / 인간 검수자가 36/108프레임 시트 + repair_patches 검증
   │
   ▼
[샌드박스 핀포인트 보수] #41 draft_session(create) → #44 batch_edit / set_grade / set_transform / set_captions
   └─ 이상 없으면 commit, 불만족 시 discard 롤백 → 재내보내기 및 재검수 통과
```

---

## 2. 두 핵심 도구의 업그레이드 상세 설명

### 2.1 `#76 view_contact_sheet`: 36 / 108 프레임 분할 검수 시트 & 완성 파일 직접 스캔

업그레이드된 `view_contact_sheet`는 MCP 응답 내에 Base64 JPEG를 직접 반환해 멀티모달 모델이 즉시 판독하게 할 수도 있고, `output_dir`을 지정해 사람이나 배치 검수용으로 디스크에 영구 저장할 수도 있습니다.

| 파라미터 | 타입 / 선택값 | 기본값 | 설명 |
| :--- | :--- | :--- | :--- |
| `source` | `"timeline"` \| `"asset"` \| `"file"` | `"timeline"` | `"file"` 모드 신규 추가: 프로젝트 생성 없이 임의 MP4/MOV 완성본을 직접 스캔 |
| `path` | `string` | `""` | `source="file"`일 때 필수. 완성본 절대 경로 |
| `preset` | `"custom"` \| `"review_36"` \| `"review_108"` | `"custom"` | `review_36` 기본 `36`프레임(6×6 1장); `review_108` 기본 `108`프레임(6×6 3장) |
| `count` | `integer (1..108)` | `6`(`review_36`=36, `review_108`=108) | 전체 영상 또는 지정 구간 내 균등 샘플링 총 프레임 수 |
| `cols` | `integer (1..8)` | `3`(프리셋 모드는 `6`) | 페이지당 열 개수 |
| `frames_per_sheet` | `integer (1..36)` | `36` | 페이지당 최대 타일 수; `count > frames_per_sheet`이면 자동 페이지 분할 |
| `tile_width` | `integer (120..640)` | `320`(프리셋 모드는 `240`) | 개별 썸네일 타일 너비(자동 짝수 정렬) |
| `jpeg_quality` | `integer (2..15)` | `5` | FFmpeg MJPEG 화질 계수. 숫자가 작을수록 화질이 선명함 |
| `output_dir` | `string` | `""` | 선택적 디스크 디렉터리; 지정 시 `review_sheet_01.jpg`..`review_sheet_NN.jpg`로 기록하고 `sheets[].path`에 경로 반환 |

**반환 JSON 핵심 필드**:
- `sheet_count`: 총 페이지 수(예: `review_108`은 `3` 반환)
- `sheets[]`: 페이지별 메타데이터 배열(`sheet_index`, `width`, `height`, `cols`, `rows`, `frame_start`, `frame_end`, `count`, `bytes` 및 선택적 `path` 포함)
- `tiles[]`: 각 타일의 샘플링 인덱스, 소속 페이지, 모서리 `label`(예: `[1] 0.00s`) 및 정확한 타임스탬프 `time`

### 2.2 `#75 verify_export_qa`: 정지 샷 / 과다 노출 / 자막 튐 및 `repair_patches`

`verify_export_qa`는 기존 단일 패스 FFmpeg + BS.1770-4 디코딩 스캔(블랙 스크린, 프리즈 프레임, 무음, 트루 피크 클리핑 `> -0.3 dBTP`, 라우드니스 편차, 컨테이너 규격 불일치, 5% 세이프 존 텍스트 잘림)에 더해 3대 화면 리듬 및 광학 품질 지표를 추가했으며, 모든 신규 임계값은 `<= 0`을 전달해 개별 비활성화할 수 있습니다:

| 신규 파라미터 | 기본값 | 탐지 대상 & 출력 지표 | 발생 경고 `code` |
| :--- | :--- | :--- | :--- |
| `max_static_shot_sec` | `4.2`(초) | 극저움직임(`mad < 6.5 && luma_delta < 10.0`) 시간 초과. 이미 `freeze_segments`로 판정된 하드 프리즈(중복 `>= 80%`)는 자동 제외하며 `metrics.static_shot_segments` 출력 | `STATIC_SHOT_TOO_LONG` |
| `overexposure_luma_pct` | `12.0`(`%`) | 단일 프레임 내 휘도 `luma >= 245` 픽셀 비율 초과. `metrics.overexposed_frames`, `metrics.peak_overexposure_pct`, `metrics.overexposed_segments` 출력 | `OVEREXPOSED_FRAMES` |
| `subtitle_jump_ratio` | `0.06` | 비컷(non-cut) 상태(`mad < 22.0`)에서 하단 자막 바의 정규화 세로 위치 튐이 임계값 초과. `metrics.subtitle_y_jumps[]`(`time`, `prev_y_norm`, `cur_y_norm`, `delta_y_norm`, `delta_px` 포함) 출력 | `SUBTITLE_Y_JUMP` |

동시에 응답 루트에 **`repair_patches[]`** 배열이 추가되어 모든 `issues[]` 항목을 표준 보수 액션 제안으로 자동 매핑합니다:

| `issue_code` | 기본 `suggested_tool` | 대표 `arguments_hint` |
| :--- | :--- | :--- |
| `STATIC_SHOT_TOO_LONG` | `set_transform` | `{ "time": ..., "scale": 1.12, "move": "inOut", "note": "Insert cut/B-roll or Ken Burns punch-in" }` |
| `OVEREXPOSED_FRAMES` | `set_grade` | `{ "time": ..., "highlights": -0.25, "exposure": -0.20 }` |
| `SUBTITLE_Y_JUMP` | `set_captions` | `{ "position": 0.84, "anchor": "bottom_center", "note": "Normalize caption vertical anchor/position" }` |
| `BLACK_FRAMES` | `close_gaps` | `{ "track": "V1", "at": ... }` |
| `FREEZE_FRAMES` | `trim_clip` | `{ "at": ..., "note": "Trim held/frozen tail or insert B-roll" }` |
| `AUDIO_CLIPPING` / `LOUDNESS_DEVIATION` | `set_audio` | `{ "target_lufs": -14.0, "true_peak_ceiling_db": -1.3 }` |
| `AUDIO_SILENCE` | `remove_silences` | `{ "threshold_db": -38.0, "min_silence_sec": 0.5 }` |

---

## 3. 5단계 표준 실전 SOP(MCP 호출 예시 포함)

### 1단계: 검수 대기 시사본 내보내기
먼저 `export`로 초편집 버전을 생성하고(빠른 `mp4` / `h264_nvenc` 권장) 출력 절대 경로(예: `E:/renders/draft_cut_v1.mp4`)를 기록합니다.

### 2단계: 단일 패스 정량 건강검진 실행
```json
{
  "tool": "verify_export_qa",
  "arguments": {
    "path": "E:/renders/draft_cut_v1.mp4",
    "expected_width": 1920,
    "expected_height": 1080,
    "expected_fps": 60,
    "target_lufs": -14.0,
    "max_static_shot_sec": 4.2,
    "overexposure_luma_pct": 12.0,
    "subtitle_jump_ratio": 0.06
  }
}
```
> 반환값이 `passed === true`이고 `score === 100`이더라도, "수치는 통과했으나 구도/스토리 연결이 부자연스러운" 경우를 방지하기 위해 3단계 전역 시각 시맨틱 대조까지 수행하는 것을 권장합니다.

### 3단계: 36프레임 또는 108프레임 고밀도 파노라마 시트 생성
- 숏폼 영상(15–60s)은 `review_36`(`6×6` 1장) 권장:
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_36",
    "output_dir": "E:/renders/review_boards"
  }
}
```
- 장편 영상(>60s)은 `review_108`(`6×6` 3장, `review_sheet_01.jpg` ~ `review_sheet_03.jpg`로 자동 분할 저장) 권장:
```json
{
  "tool": "view_contact_sheet",
  "arguments": {
    "source": "file",
    "path": "E:/renders/draft_cut_v1.mp4",
    "preset": "review_108",
    "output_dir": "E:/renders/review_boards"
  }
}
```

### 4단계: 독립 2차 검수 모델 판독 및 `?draft=` 샌드박스 내 핀포인트 보수
1. `review_sheet_*.jpg`와 `repair_patches[]`를 함께 독립적인 시각 2차 검수 모델/검수자에게 전달해 수정이 필요한 시점 `time`과 대상 클립을 특정합니다.
2. 메인 타임라인 프로젝트 오염을 방지하기 위해 먼저 격리된 드래프트 샌드박스를 생성합니다:
```json
{
  "tool": "draft_session",
  "arguments": { "action": "create", "label": "dual-review-fix" }
}
```
3. `repair_patches`의 `suggested_tool`과 `arguments_hint`에 따라 해당 클립에 핀포인트 보수를 실행합니다(예: 4.2s 초과 정지 샷에 완만한 줌인 추가, 과다 노출 샷의 하이라이트 및 노출 낮추기, 자막 `position=0.84` 통일). 여러 원자적 작업은 `batch_edit`으로 한 번에 묶어 제출할 수 있습니다.
4. 샌드박스 내에서 `view_contact_sheet(source="timeline", preset="review_36")`으로 수정 반영을 확인한 뒤, 샌드박스를 메인 프로젝트로 커밋 병합합니다:
```json
{
  "tool": "draft_session",
  "arguments": { "action": "commit" }
}
```

### 5단계: 재내보내기 및 2차 재검증 최종 승인
정식 `export`(예: `E:/renders/final_cut_v2.mp4`)를 실행한 후 다시 `verify_export_qa`를 호출해 모든 이상 항목이 0이고 `score == 100`임을 검증하면 클로즈드 루프가 완료됩니다.

---

## 4. 주요 시나리오별 임계값 튜닝 및 주의사항

1. **튜토리얼 화면 녹화 / PPT 해설 등 정적 화면**: UI 정지 화면이 4.2s를 넘는 것은 정상 표현이므로 `max_static_shot_sec`를 `10.0`으로 완화하거나 `0`으로 설정해 해당 검사를 끄면 불필요한 `STATIC_SHOT_TOO_LONG` 감점을 방지할 수 있습니다.
2. **하이콘셉트 플래시 화이트 트랜지션 / 초고휘도 테크 배경**: 인트로나 트랜지션에서 의도적으로 짧은 대면적 고휘도를 연출했다면 `overexposure_luma_pct`를 `25.0`이나 `0`(끄기)으로 상향하거나 본편 샷 구간만 시트와 대조해 수동 확인하세요.
3. **컷 전환 시의 허위 자막 위치 튐 경고**: 동일 구간에서 인물 컷이 전환될 때 자막 스타일이 바뀐 경우 내부적으로 `mad < 22.0` 필터로 하드 컷을 이미 제외합니다. 만약 연속 디졸브 전환에서 경고가 뜬다면 먼저 `view_contact_sheet`로 해당 `time` 앞뒤 2칸을 확인한 뒤 `set_captions` 통일 여부를 결정하세요.
4. **`output_dir` 캐시 정리**: `view_contact_sheet`는 매번 `review_sheet_01.jpg..NN.jpg`를 동일 파일명으로 덮어씁니다. 이전에 `review_108`(3장)을 썼다가 다음 회차에 `review_36`(1장)으로 바꿀 경우, 이전 `02`/`03` 시트와 혼동되지 않도록 검수 회차별로 새 하위 디렉터리(예: `round_01/`, `round_02/`)를 생성하는 것을 권장합니다.
