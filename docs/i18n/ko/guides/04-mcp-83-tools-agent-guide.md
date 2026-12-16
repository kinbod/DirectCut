> **언어 / Languages**: [English](../../en/guides/04-mcp-83-tools-agent-guide.md) · [简体中文](../../../培训/04-DirectCut-83工具MCP外部AI智能体接入与避坑指南.md) · [日本語](../../ja/guides/04-mcp-83-tools-agent-guide.md) · **한국어**

# DirectCut 83도구 MCP 외부 AI 에이전트 연동 및 시행착오 방지 실전 가이드(`v1.0.0+`)

> **대상 독자**: MCP를 통해 DirectCut을 제어하려는 모든 외부 AI 코딩/크리에이티브 에이전트(**Claude Code, Codex CLI, Cursor, Antigravity, Windsurf 또는 자체 제작 Agent**) 및 개발자.
> **영문 머신 빠른 참조**: [docs/AI_AGENT_GUIDE.md](../AI_AGENT_GUIDE.md)

---

## 1. 정확한 멘탈 모델 먼저 세우기: DirectCut이란 무엇이며, 강점과 경계는 어디인가

DirectCut은 100% 로컬에서 실행되는 MIT 오픈소스 **C++20 + WebGPU (`wgpu-native`) + FFmpeg 9.1 LGPL + `miniaudio`** AI 네이티브 NLE 워크스테이션으로, 소프트웨어 전체 **83/83개 편집·색보정·VFX·오디오·내보내기·품질 검사 기능**을 모두 MCP로 노출합니다.

| 작업 유형 | 권장 전략 | 이유 |
| :--- | :--- | :--- |
| **숏폼 드라마 몽타주 / AI MV / 디지털 휴먼 토킹헤드 / 팟캐스트 무음 제거 / 듀얼 스크린 동기화 리뷰 / 9:16 얼굴 회피 세로 편집** | **100% DirectCut 네이티브로 일괄 처리** | WebGPU 합성 + NVENC 내보내기 실측 `52–107 fps`(Python/FFmpeg/Remotion 대비 `4.3×–14.6×` 빠름), 전 구간 **`0.0 ms`** 완전 제로 드리프트, `-14.0 LUFS / <= -2.0 dBTP` 방송 규격 단번에 통과, 동시에 사람이 데스크톱에서 언제든 미세 조정할 수 있도록 `.dcut` + `.room` 오픈 프로젝트를 함께 보존합니다. |
| **고강도 코드 기반 데이터 시각화 장편** (롤링 숫자, SVG 곡선 드로잉, CSS 3D 원근 카메라 호흡 흔들림, 스포트라이트 블러 카드) | **하이브리드 골든 아키텍처: 상위 코드 엔진(Remotion / Three.js / Blender)은 고동작 인포그래픽 짧은 클립만 출력 + DirectCut이 전편 멀티트랙 조립 및 믹싱 내보내기 담당** | DirectCut은 2D 트랙 기반 NLE 엔진(9속성 큐빅 베지어 키프레임 포함)이며 내장 Chromium DOM/SVG 엔진이 없습니다. `>6s` 정적 PNG 카드를 대량 삽입하면 데이터 애니메이션이 없을 뿐 아니라 `verify_export_qa`에서도 정직하게 `FREEZE_FRAMES`를 보고합니다. |

---

## 2. 30초 만에 두 가지 연동 방식 선택(HTTP 실시간 프리뷰 vs Headless 백그라운드)

### 방식 A: Streamable HTTP MCP (데스크톱 앱 연결, WYSIWYG 실시간 프리뷰 + 고스트 트랙 애니메이션)
DirectCut 데스크톱 앱을 실행하면 로컬 루프백 `http://127.0.0.1:47920/mcp`에서 자동 수신 대기합니다(앱 내 원클릭 설정 마법사로 각 클라이언트에 자동 기록할 수도 있음):

```json
{
  "mcpServers": {
    "directcut": {
      "url": "http://127.0.0.1:47920/mcp"
    }
  }
}
```

- **세션 헤더 전달**: 최초 `initialize` 응답에서 `Mcp-Session-Id`가 반환되므로, 이후 모든 `tools/call` 요청 시 HTTP Header에 그대로 실어 보내야 합니다.
- **샌드박스 시범 편집(강력 권장)**: 먼저 `draft_session({ action: "open" })`을 호출해 `token`을 얻고, 모든 일괄 수정 요청을 `http://127.0.0.1:47920/mcp?draft=<token>`으로 전송한 뒤, 검수에 만족하면 `commit`, 불만족 시 원클릭 `discard`로 메인 타임라인 오염 없이 되돌립니다.
- **자동화 스크립트 격리 다중 실행(Windows)**: 사용자가 편집 중인 메인 창을 오염시키지 않으려면 Electron 실행 시 환경 변수 `DIRECTCUT_ALLOW_MULTI_INSTANCE=1`, `DIRECTCUT_NO_QUIT_PROMPT=1`, `DIRECTCUT_MCP_PORT=<빈 포트>`를 설정하고 `--user-data-dir=<임시 디렉터리>`를 전달한 뒤, 표준 출력에서 `MCP Server listening at http://127.0.0.1:<port>/mcp`를 캡처하면 완전히 격리 실행됩니다.

### 방식 B: Headless Stdio MCP (창 없는 순수 백그라운드 배치 처리)
```json
{
  "mcpServers": {
    "directcut": {
      "command": "directcut-cli.exe",
      "args": ["--mcp", "--from", "antigravity"]
    }
  }
}
```

---

## 3. 외부 AI 에이전트 '블라인드 컷' 방지 6단계 골든 SOP

1. **프로젝트 생성 및 트랙 확인**: `new_project({ title, width, height, fps, hdr })` → `get_project()`로 초기 트랙 수 확인 → 필요시 `add_track({ kind: "video" | "audio" })`.
2. **배치 가져오기 및 경로 매핑**: `import_media({ paths })` (배치당 `<= 25`개 파일 권장) → `list_media()`에서 소문자 슬래시 통일 경로로 `path -> asset.id` 매핑.
3. **보고 자르기(블라인드 컷 엄금)**: 컷을 넣기 전 반드시 `look_at_media`로 컨택트 시트를 확인하고, `analyze_media`로 BPM/하이라이트/무음 구간을 얻거나 `get_transcript`로 단어 단위 타임스탬프를 읽어야 합니다.
4. **샌드박스 내 순차 트랙 배치 및 원음 분리 제거**:
   - 배속 변경 시 반드시 **`add_clip` → 즉시 `set_speed(..., preserve_pitch: true)` → 새 `end` 읽기 → 다음 클립 배치** 순서를 엄수하세요. 전체를 깔아둔 뒤 일괄 배속 변경하여 타임라인이 어긋나게 하는 것은 엄금입니다.
   - 영상 소스에 자체 오디오가 들어 있으나 외부 정밀 믹싱 멀티트랙 오디오를 붙일 때는 `add_clip`이 반환한 `added` 배열에 `A*` 오디오 클립이 있는지 확인하고, 있다면 즉시 `detach_audio({ clip_id: vClip.id })` + `delete_clips({ clip_ids: [aClip.id], ripple: false })`를 실행하세요.
5. **다차원 자체 점검 + 이중 프로젝트 저장**:
   - `draft_session({ action: "commit", token })`으로 커밋;
   - `get_frame` / `view_contact_sheet`를 호출해 앞·중간·끝 프레임을 샘플 검사하고, `get_scopes`로 노출과 색 편향을 점검;
   - `project_health_check({ auto_fix: false, check_loudness: true })`로 오프라인 미디어/블랙 프레임/클리핑 배제;
   - **`.dcut`과 `.room`을 반드시 동기 저장**(`save_project` 2회 호출)하여 사람이 언제든 데스크톱 앱에서 미세 조정을 이어갈 수 있도록 보장합니다.
6. **하드웨어 내보내기 + QA 클로즈드 루프**:
   - `export({ ..., wait: false })` 호출 → `raw_status === "done"`이 될 때까지 `export_status` 폴링 → `verify_export_qa`를 호출해 해상도, 프레임레이트, 블랙 프레임, 프리즈 프레임, 세이프 존, 최종 라우드니스를 검증합니다.

---

## 4. 실기 테스트 기반 함정 회피 및 정밀 환산 매뉴얼(시행착오 90% 절감)

### 함정 1: `add_*` 도구별 반환 구조 차이(및 신규 패치 호환 작성법)
- `add_clip`은 `{"added": [{ "id": "...", "track": "V1", "start": 0, "end": 4.2 }, ...]}`(비디오·오디오 연동 쌍을 포함한 **배열**)을 반환합니다;
- `add_solid`는 `[{ "id": "...", ... }]`(클립 배열)을 반환합니다;
- `add_title`은 이제 통합 하위 호환 반환 형식으로 업그레이드되었습니다: `{"clip_id": "...", "added": { "id": "...", "track": "V4", "start": ..., "end": ... }, "clips": [...]}`.
- **권장 범용 ID 추출 방식**:
  - 타이틀: `const titleId = res.parsed?.clip_id || res.parsed?.added?.id || res.parsed?.added?.[0]?.id`
  - 또한 **`add_title`이 이제 선택 인자 `x`(`0..1`), `y`(`0..1`), `color`(`#RRGGBB`), `bold`를 직접 지원하므로**, 듀얼 트랙 주/부 타이틀을 한 번에 위치 지정해 기본값 `(0.5, 0.5)`에 전부 겹쳐 쌓이는 문제를 피할 수 있습니다.

### 함정 2: 커스텀 32³ `.cube` 3D LUT 적용 시 `lut`가 아니라 `look`을 전달해야 합니다!
- `set_grade`의 내장 룩과 외부 `.cube` LUT는 **`look`** 인자 + **`look_intensity`**(`0.0..1.0`)를 공용으로 사용합니다:
  ```json
  { "name": "set_grade", "arguments": { "clip_id": "<CLIP_ID>", "look": "C:/luts/drama_35mm_soft_toe.cube", "look_intensity": 1.0 } }
  ```
- **실측 이점**: 커스텀 Python/CPU 35mm 소프트 토(`k_toe`) + `tanh` 하이라이트 숄더 + 하이라이트 채도 억제 커브를 `32³ .cube`로 구워 `set_grade`에 전달하면 DirectCut WebGPU `grade_lut.wgsl` 상에서 단일 프레임 오차가 불과 **`MAE = 0.309 / 255`**에 그칩니다. 4샷 드라마에서 CPU 광학 스택 원본 대비 전체 화면 `SSIM`이 `0.8215`에서 **`0.9743`(최고 `0.9827`)**로 급상승하며 속도도 `6.6×` 빨라졌습니다!

### 함정 3: `set_fx_stack` 시네마 광학 파라미터 안전 구역(어두운 장면에 기본값을 전부 겹치지 마세요)
- `fx_post.wgsl` 기본 임계값은 범용 스타일화 성향이므로 어두운 실사 인물 장면에 고강도로 중첩하면 암부 블랙 토가 눌리고 채도가 과도해지기 쉽습니다:
  - `halation`: 기본 임계값 `0.58`은 중간 밝기 피부톤을 붉게 만들므로 실사 영화에서는 명시적으로 `params: { threshold: 0.76 }` + `intensity: 0.04~0.06`을 전달하세요;
  - `vignette`: 기본 `r_inner = 0.32`부터 어두워지므로 부드러운 영화 비네팅은 `params: { radius: 0.95, softness: 0.55 }` + `intensity: 0.05~0.07`을 전달하세요;
  - `film_grain`: 섬세한 35mm 은염 입자는 `intensity: 0.03~0.05` 범위로 제어하세요;
  - `clarity`: RGB 3채널 모두의 대비를 높이므로 어두운 드라마 장면에서는 끄거나 `<= 0.08`을 권장합니다(톤 커브는 3D LUT로 제어).

### 함정 4: `set_transition`에서 `Nothing ends where this clip starts on its track` 오류 발생
- DirectCut은 동일 트랙의 인접한 두 클립이 앞뒤로 빈틈없이 정확히 맞닿아야(프레임 정렬) 트랜지션을 허용합니다.
- **올바른 해결책**: 항상 이전 `add_clip` 반환 객체의 **`actualEnd`**를 다음 클립의 `start`로 사용하고 부동소수점 지속시간을 직접 누적하지 마세요. 또한 트랜지션 길이는 `Math.min(reqDur, prevDur * 0.4, curDur * 0.4)`로 엄격히 제한하세요.

### 함정 5: `set_captions`(`ffmpeg_ass` 엔진) 글자 크기 및 `MarginV` 정밀 환산
- `libass`의 `Fontsize`는 Windows GDI 전체 줄 높이를 기준으로 계산되므로 시각적 실제 글자 높이는 CSS `fontSize`의 약 **`0.78×`**입니다:
  - 영화풍 테두리 없는 한 줄 드라마 자막: `preset: "cinema_clean", size: 52, outline_width: 2.0`;
  - 1080p 해설/튜토리얼용 고가독성 큰 글자(CSS `64px` 대응): **`size: 72~76, outline_width: 4.5~5.5`** 권장.
- DirectCut 내부 하단 여백 계산 정밀 공식(`ffmpeg_filter.cpp:449`):
  $$\text{MarginV} = \mathrm{round}\big((1 - \text{position}) \times H - 0.35 \times \text{size}\big)$$
  - 예컨대 1080p에서 `MarginV = 120px`(`size = 52`)에 정확히 맞추려면 역산하여 **`position = 0.872`**를 전달하고, 튜토리얼 영상의 `top = 922`(하단 간격 `~94px`)에 맞추려면 **`position = 0.89`**를 전달하세요.

### 함정 6: 좌우 2분할 화면 및 PIP는 `set_pixel_slot`을 우선 사용하세요
- `set_transform`의 정규화 이동/스케일을 수동 환산하는 대신 직접 호출하세요:
  ```json
  { "name": "apply_layout_and_reframe", "arguments": { "action": "set_pixel_slot", "clip_id": "<CLIP_ID>", "shape": "rect", "x": 0, "y": 244, "width": 960, "height": 540, "focus_y": 0.5 } }
  ```
- `rect` / `rounded` / `circle` 3가지 크롭 형태를 지원하며 투명 RGBA HUD PNG에 픽셀 단위로 정확히 밀착되고 CPU 스케일링 손실이 전혀 없습니다. 루프 필러 클립을 배치할 때는 회당 길이를 `srcDur - 2/fps` 이내로 제한하고 프레임 그리드에 정렬하세요.

### 함정 7: 방송급 제로 드리프트 내보내기 골든 파라미터
```json
{
  "name": "export",
  "arguments": {
    "output_path": "E:/out/master_1080p.mp4",
    "format": "mp4",
    "shape": "original",
    "height": 1080,
    "codec": "h264",
    "color_space": "sdr",
    "quality": "high",
    "include_audio": true,
    "loudness": -14.0,
    "mastering_engine": "ffmpeg_avfilter",
    "subtitle_engine": "ffmpeg_ass",
    "wait": false
  }
}
```
- 전 구간 `BT.709 / BT.2020` `sws_setColorspaceDetails` 컬러 매트릭스 정밀 보정과 결합하여, 실측 전 편 **`0.0 ms` 완전 오디오-비디오 동기화, `-14.0 LUFS`, `<= -2.0 dBTP`, 표준 `BT.709 (tv)` 규격 출력**을 달성합니다.

---

## 5. 고빈도 3대 장르 구성 템플릿 요약

1. **내러티브 숏폼 드라마 / AI MV (비디오 1트랙 + 오디오 3–4트랙)**: `V1` 스트레이트 컷 + `set_grade(look=".cube")` + 미세한 `halation/vignette/film_grain`; `A1` 대사(`ffmpeg_filter`로 `broadcast_voice` 또는 `highpass` 적용 가능), `A2–A4` 트랙 분리로 앰비언스 노이즈 플로어, Foley, `450ms` 선행 J-Cut 사운드스케이프 배치; `set_captions("cinema_clean")` + `ffmpeg_ass`.
2. **좌우 2분할 비교 리뷰 대작 (비디오 4트랙 + 오디오 1–2트랙)**: `V1` `add_solid` 단색 배경판 → `V2` 좌측 슬롯 `set_pixel_slot(0, 244, 960, 540)` → `V3` 우측 슬롯 `set_pixel_slot(960, 244, 960, 540)` → `V4` 1920×1080 투명 HUD PNG → `A1` 48kHz 동기 원음 + `set_marker` 챕터 마커.
3. **심층 해설·교육 하이브리드 마스터 조립 (비디오 6트랙 + 오디오 3트랙)**: `V1` 호스트 토킹헤드 + 블루프린트/백지 배경 + Remotion으로 내보낸 고동작 인포그래픽 숏클립(`set_transition` 16종 GPU 트랜지션 병행) → `V2/V3` 2분할 실사 비교 `set_pixel_slot` → `V4/V5` `add_title` 원스텝 위치 지정 주/부 모션 타이틀 + 투명 HUD → `V6` 우하단 상시 스탬프 → `A1` 보이스(`broadcast_voice`) + `A2/A3` 충돌 방지 교차 큐 SFX → `set_captions` + NVENC 초고속 최종 조립.
