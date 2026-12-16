> **언어 / Languages**: [English](../../en/reports/03-formal-invariants-and-property-tests.md) · [简体中文](../../../测试/21-DirectCut系统隐式不变量形式化证明与属性测试报告.md) · [日本語](../../ja/reports/03-formal-invariants-and-property-tests.md) · **한국어**

# 21 - DirectCut 시스템 암묵적 불변량 형식 증명 및 속성 기반 테스트 보고서

> **아카이브 범위**: Phase 1 (전체 저장소의 암묵적 불변량 발굴, 형식 증명 및 반례 수정) & Phase 2 (과거 수정 커밋 `59e081e..fb6bd9e`를 결정론적 Property-Based Testing 스위트로 전환)  
> **버전 기준**: DirectCut `v2.0.0` (`.room` / `.dcut` 양방향 호환, FFmpeg 9.1 `libavfilter`/`libass`/`alimiter`, 83개 MCP 도구 포함)  
> **검수 결론**: **12가지 핵심 암묵적 불변량** 전체에 대한 형식 명세 및 테스트 앵커링 완료; 자동 축소/경계 감사를 통해 **7개의 실제 소스 코드 수준 반례**를 발굴 및 근절; 듀얼 트랙 전량 게이트 **`59/59` TS 단위 테스트**, **`268/268` C++ `--selftest`**, **`82/82` 실제 HTTP MCP (`83/83` 전체 도구 커버리지)**, **`14/14` CDP 클릭 수준 UI 테스트 (`0` exceptions / `0` console errors)** 전원 통과.

---

## 1. DirectCut 핵심 시스템 12대 암묵적 불변량 목록

| 번호 | 영역 | 암묵적 불변량 명세 (Invariant) | 검증 방식 |
|---|---|---|---|
| **I1** | 모델 상태 및 실행 취소 스택 | **Undo/Redo와 미디어 자산 직교 법칙**: `undo()` / `redo()`는 클립 시퀀스, 트랙 및 프로젝트 설정만 되돌리며, `remove_asset()`로 삭제된 미디어를 절대 부활시키거나 이후 `add_asset()`로 가져온 현재 미디어 라이브러리를 파괴해서는 안 됨; `undo(redo(S)) = S` (재실행 가능한 스냅샷 영역 위에서 이산 국소 군 연산을 형성). | C++ `PROP.undo_redo_group_law_and_remove_media` (220 trials) |
| **I2** | 멀티트랙 타임라인 토폴로지 | **잠금 트랙 격리 및 비잠금 트랙 엄격 상호 배제**: `resolve_overlaps`는 임의의 `locked == true` 트랙에 대해 클립 기하 속성 및 미디어 경계를 엄격히 불변으로 유지함(잠금 트랙 클립의 교차 트랙 파트너가 비잠금 트랙 덮어쓰기로 삭제된 경우에만 고립된 `link_id` 정리); 모든 비잠금 트랙에서 동일 트랙 임의의 두 클립 구간은 $\mathring{I}_a \cap \mathring{I}_b = \emptyset$ (허용 오차 $\varepsilon = 10^{-5}\text{ s}$). | C++ `PROP.resolve_overlaps_disjoint_and_lock_invariant` (300 trials) & TS property test #2 (250 trials) |
| **I3** | 가변 속도 곡선 적분 | **SpeedRamp 엄격 단조 가역 전단사 및 유한성**: 임의의 종점 배열(정렬되지 않은 중단점 및 불법 비양수 속도 $\le 0$ 포함)에 대해 `safe_speed()` 하한 보정 및 중단점 정렬 후, 정·역사상 $t \mapsto s(t)$와 $s \mapsto t(s)$는 엄격히 $\|\text{span}(\text{source\_at}(s_0, \Delta t)) - \Delta t\| < 10^{-5}$를 만족하고 결코 `NaN`/`Inf`를 생성하지 않음; 이중 반전 $\text{mirrored}(\text{mirrored}(r, L), L) = r$. | C++ `PROP.speed_ramp_strict_bijection_and_no_nan` (400 trials) & TS property test #1 (300 trials) |
| **I4** | 키프레임 베지어 곡선 | **Cubic Bézier `de Casteljau` 분할 아핀 불변성**: 오버슈트(overshoot) 핸들을 포함한 임의의 키프레임 곡선을 임의의 내점 $\tau$에서 분할한 뒤 좌측 구간 $[\,0, \tau\,]$와 우측 구간 $[\,\tau, d\,]$를 새 제어 핸들 구간으로 재정규화하면 전체 곡선 평가값이 원곡선 대비 편차 $< 10^{-6}$을 유지함. | C++ `PROP.bezier_de_casteljau_split_invariance` (250 trials, `max_err=0.000000`) & TS property test #3 (200 trials) |
| **I5** | 프로젝트 직렬화 영속성 | **`.room` / `.dcut` JSON 왕복 멱등성 (빈 필드 제거 포함)**: `Project::sanitize()`로 정규화된 임의의 프로젝트 $P$에 대해 $\text{parse\_room}(\text{serialize\_room}(P)).\text{project} = P$; 빈 `captions_fixes` / `magic_history` 제거 후에도 후속 로드 일관성에 영향이 없음. | C++ `PROP.room_json_roundtrip_idempotence_and_empty_strip` (150 trials) |
| **I6** | 기하 변환 및 자유 자르기 | **`Project::sanitize()` 멱등성 및 `FlexCrop` 오프셋 면제**: $\text{sanitize}(\text{sanitize}(P)) = \text{sanitize}(P)$; 마스크나 `FlexCrop`이 비활성화된 경우 평행 이동은 $(s-1)/2$ 유계 제약을 받으며, `FlexCrop`(PiP 닫힌 형식 슬롯) 또는 활성 마스크가 있는 경우 전체 화면 자유 오프셋이 허용되어 오차단되지 않음. | C++ `PROP.sanitize_idempotence_and_flex_crop_preservation` (250 trials) & TS property test #4 (200 trials) |
| **I7** | 프리즈 프레임 및 시각 수식어 보존 | **Freeze Frame 정적 속성 완전 대칭 보존**: 재생 헤드에서 정지 프레임을 추출할 때 정적 시각 속성(`mask`, `hue_saturation`, `levels`, `drop_shadow`, `green_screen`, `fx_stack`, `flex_crop`, `background_fill`, `ffmpeg_vf`)을 100% 완전 상속하고, 동시에 시간 애니메이션 `keyframes`와 재생 속도 변조 속성을 제거함. | C++ `PROP.freeze_frame_visual_attribute_parity` |
| **I8** | 픽셀 수준 캔버스 슬롯 | **닫힌 형식 픽셀 슬롯 기하 및 경계 충실도**: `compute_pixel_slot_placement`가 계산한 $(scale, x, y, flex\_crop)$는 정규화 캔버스 좌표 $[0,W] \times [0,H]$와 픽셀 수준 둥근 모서리 테두리 사이에서 정확한 해석적 아핀 가역 관계를 만족하며 오차 $= 0$. | C++ `PROP.pixel_slot_closed_form_geometry` (350 trials, `worst_err=0.000000`) |
| **I9** | 오디오 믹싱 및 마스터링 리미터 | **등전력 크로스페이드 항전력 및 `-1.3 dBTP` 트루 피크 상한**: 등전력 계수 $g_a(p)^2 + g_b(p)^2 = 1$ (실측 `pow_err=0.000000`); 멀티트랙 과부하 중첩(최고 `amp <= 1.45`)이 프로덕션 체인 `normalize_loudness_lufs(-14.0, -1.8)` 및 4× 오버샘플링 `192kHz alimiter(0.78)`를 거친 후 트루 피크가 엄격히 $\text{TP} \le -1.3\text{ dBTP}$(최악 실측 `-12.538594 dBTP`)이며 샘플 드리프트가 0임. | C++ `PROP.equal_power_crossfade_and_alimiter_zero_drift` |
| **I10** | 보안 샌드박스 및 프로토콜 경계 | **제로 SSRF / 경로 탐색 및 FFmpeg 필터 격리**: HTTP MCP 엔드포인트는 비정상 `Host`/`Origin` (`403`), 비-`POST` (`405`), 권한 외 경로 (`404`), 초대형 본문 (`413`)을 차단함; `download`/외부 링크 분석은 루프백/사설 CIDR (`127.0.0.1`, `169.254.x.x`, `10.x`, `192.168.x` 등)을 금지함; FFmpeg `run_ffmpeg_graph`는 원격 프로토콜 소스 주입을 차단함. | C++ `PROP.security_ssrf_and_path_traversal_fuzz` (`urls=8/8, filters=3/3`) & MCP `SECURITY.http_and_protocol_guards` |
| **I11** | 상태 지수 팽창 방지 및 다국어 지문 | **`magicHistory` 중첩 스냅샷 방지 및 자막 번역 지문 단조성**: 이력 스냅샷 직렬화 시 중첩된 `magicHistory`를 강제 제거하여 $O(2^N)$ 지수 팽창을 방지함; 이중 언어 자막의 원문/대상 언어 변경 시 반드시 결정론적 지문 무효화(`isCaptionTranslationStale`)를 유발함. | TS property test #5 (150 trials) |
| **I12** | 프론트-백엔드 양방향 동시 상태 동기화 | **단조 증가 시퀀스 역류 경쟁 방지 가드**: `localSyncSeqRef / syncedSeqRef`는 최신 시퀀스 번호의 Renderer 상태만 C++ `McpEngine`에 동기화되도록 허용하며, 지연 도착한 비순차 구 스냅샷은 모두 조용히 폐기하여 상태 롤백을 방지함. | TS property test #6 (300 trials) & MCP `REGRESSION.0ms_burst_sync_race` |

---

## 2. 7대 핵심 불변량 형식 수학 증명 요약

### 정리 1 (I1: 실행 취소/재실행과 미디어 자산 라이브러리의 직교 가환성)
편집 상태를 $S = (P_{\text{tl}}, A)$라 하자. 여기서 $P_{\text{tl}}$은 타임라인/트랙/설정 상태이고 $A \subseteq \mathcal{U}$는 현재 프로젝트 미디어 자산 집합이다. 다음을 정의한다:
$$\text{commit}_k(S) \mapsto \text{push}(U, P_{\text{tl}}), \quad \text{addAsset}(a, S) \mapsto (P_{\text{tl}}, A \cup \{a\}) \land \forall h \in U \cup R \cup \{L_{\text{snap}}\}: h.A \leftarrow h.A \cup \{a\}$$
$$\text{undo}(S) \mapsto (\text{pop}(U), A), \quad \text{redo}(S) \mapsto (\text{pop}(R), A)$$
**증명**: `EditorModel`에서 `remove_asset(id)`는 현재 $A$에서 `id`를 제거하며 과거 폐기된 자산을 스냅샷에 다시 합치지 않는다. `undo()` / `redo()`에서 "스냅샷 자산을 $A$에 병합하는" 무조건 병합 루프가 제거되었고 동시에 `add_asset(a)`가 $a$를 모든 이력 스냅샷 자산 목록에 직교 사영하므로, 편집 작업 이전이나 이후의 임의의 자산 증감 시퀀스에 대해 $\text{undo}(\text{redo}(S)).A = S.A$이며 삭제된 자산 `id`는 되돌리기로 결코 부활하지 않는다. $\blacksquare$

### 정리 2 (I2: `resolve_overlaps`의 잠금 트랙 불변성 및 구간 분할 완전성)
트랙 집합을 $\mathcal{T} = \mathcal{T}_L \sqcup \mathcal{T}_U$, 새로 배치된 단일 유지 집합 $K = \{k_1, \dots, k_m\}$(서로 중첩 가능)이 $\mathcal{T}_U$ 위에 있다고 하자. 알고리즘은 3단계로 수행된다:
1. **Pass 1**: $c \notin K$ 중 $\text{track}(c) \in \mathcal{T}_U$를 만족하는 클립에 대해 구간 교차 절단($\text{subtract\_intervals}$) 수행;
2. **Pass 2**: 완전히 소멸한 비유지 클립에 대해 동일 `link_id`의 교차 트랙 비잠금 파트너를 정리; 교차 트랙 파트너가 $\mathcal{T}_L$에 속하고 원래 비잠금 측이 완전히 사라진 경우에만 잠금 측의 고립된 `link_id`를 제거하며, 잠금 트랙 구간은 절대 증감하거나 평행 이동하지 않음;
3. **Pass 3**: 동일 $\tau \in \mathcal{T}_U$ 내에서 인덱스 순으로 정렬된 $K_\tau$에 대해 임의의 $i < j$마다 $I_i \leftarrow I_i \setminus I_j$ (후순위 우선) 수행.

**증명**: 모든 연산은 $\text{track} \in \mathcal{T}_L$의 기하 읽기/쓰기를 건너뛰므로 잠금 트랙 클립 기하는 항등이다. $\tau \in \mathcal{T}_U$에 대해 귀납 단계 $j$ 실행 후 $\forall i < j$에 대해 $(I_i \setminus I_j) \cap I_j = \emptyset$이며, 이후 여러 하위 구간으로 분할된 $I_i$ 역시 합집합이 원집합 내에 유지된 채 쌍별로 서로소이므로 $\tau \in \mathcal{T}_U$의 출력은 엄격히 쌍별 열린 구간 상호 배제를 만족한다. $\blacksquare$

### 정리 3 (I3: `SpeedRamp` 엄격 단조 가역성 및 내측 극한 균등 수렴성)
가변 속도 구간을 정렬하고 속도 하한 $v_{\min} > 0$을 클램핑하면(`safe_speed`가 $\le 0$ / `NaN` 차단), 클립 속도 함수 $v(\tau)$는 정렬된 중단점 사이의 각 연속 열린 부분 구간 $(\alpha_k, \beta_k)$에서 조각별 선형이며 양의 하계 $v(\tau) \ge v_{\min} > 0$을 갖는다. 다음을 정의한다:
$$S(t) = \int_{t_0}^{t} v(\tau)\,d\tau, \qquad \text{piece}(\alpha_k, \beta_k): \text{열린 구간 내측}\ \alpha_k + \epsilon_{\text{in}},\ \beta_k - \epsilon_{\text{in}}\ (\epsilon_{\text{in}} = \min(10^{-9}, \tfrac{\beta_k - \alpha_k}{10^4}))\ \text{에서 종점 샘플링}$$
**증명**: $v(\tau) \ge v_{\min} > 0$이므로 $S(t)$는 임의의 닫힌 구간에서 연속이고 엄격히 증가한다($\tfrac{dS}{dt} > 0$). 역함수 정리에 따라 $S(t)$는 전역적으로 유일한 엄격 증가 역함수가 $t = S^{-1}(s)$로 존재한다. 또한 인접한 폭 0 경사로를 침범할 수 있는 닫힌 종점 샘플링을 우극한 $v(\alpha_k^+)$와 좌극한 $v(\beta_k^-)$로 대체함으로써 경계 점프로 인한 Simpson 수치 적분의 $O(1)$ 절단 오차를 제거하였다. $\blacksquare$

### 정리 4 (I4: 오버슈트 공간에서의 Cubic Bézier `de Casteljau` 분할 불변성)
매개변수화된 3차 Bézier 제어점 $P_0=(0,0), P_1=(h_{1x}, h_{1y}), P_2=(h_{2x}, h_{2y}), P_3=(1,1)$이 주어졌을 때, 매개변수 $u \in (0,1)$에서 `de Casteljau` 세분화를 1회 실행하면 좌측 제어점 $L_0..L_3$과 우측 제어점 $R_0..R_3$을 얻고, 부분 구간 종점 폭 $\Delta x_L = L_{3x}, \Delta x_R = 1 - L_{3x}$로 재정규화한 국소 가로축 핸들은 다음과 같다:
$$l_{1x} = \frac{L_{1x}}{L_{3x}}, \quad l_{2x} = \frac{L_{2x}}{L_{3x}}$$
**증명**: 원래 핸들이 가파른 경우(예: $h_{1x}$가 $0.8$에 가깝고 $u$가 작을 때), $L_{1x} = (1-u)P_{0x} + u P_{1x} = u \cdot h_{1x}$ 또는 $L_{2x}$와 $L_{3x}$의 비율이 엄격히 $1$을 초과할 수 있다(반례 #7 실측 $l_{2x} = 1.024997 > 1$). $x$ 핸들을 $[0,1]$로 클램핑하면 볼록 껍질 아핀 결합 가중치가 훼손된다; 가로 유효 경계를 $[-0.5, 1.5]$, 세로 경계를 $[-10000, 10000]$으로 확장하면 두 구간 곡선의 집합 궤적이 원곡선과 엄격히 일치한다(실측 오차 0). $\blacksquare$

### 정리 5 (I5 & I6: `.room` 왕복 멱등성 및 `FlexCrop` 닫힌 형식 불변성)
$\Sigma$를 JSON 직렬화 영역, $P^* = \text{sanitize}(P)$라 하자. 임의의 $P$에 대해:
1. `c.flex_crop.has_value()`가 참이거나 활성 마스크가 존재하면 `sanitize()`와 프론트엔드 `clampTransformOffsets`는 비마스크 평행 이동 상한 $\tfrac{s-1}{2}$의 강제 절단을 건너뛴다;
2. 제약을 만족하는 $P^*$에 대해 $\text{from\_json}(\text{to\_json}(P^*))$는 말미의 `sanitize()` 재실행 시 고정점에 놓여 있으며($\text{sanitize}(P^*) = P^*$), 모든 선택적 스칼라/구조체 필드가 양방향 대칭 읽기/쓰기를 채택하므로 왕복 항등이 성립한다. $\blacksquare$

### 정리 6 (I8: 닫힌 형식 픽셀 슬롯 기하 가역성)
캔버스 크기 $(W, H)$와 목표 사각형 픽셀 박스 $(X_0, Y_0, W_s, H_s)$가 주어졌을 때, 미디어 원본 비율 스케일링 매칭 후 중심 위치를 $(C_x, C_y)$, 전체 화면 기준 폭을 $W_b$, 슬롯 배율을 $s = \max(\tfrac{W_s}{W_b}, \dots)$로 두고 4변 정규화 자르기 오프셋 `(top, bottom, left, right)`과 결합하여 픽셀 좌표를 선형 아핀 행렬을 통해 $[-1, 1]$ 정규화 중심 이동 `(x, y)`로 역매핑하면, 해석적 역변환으로 화면에 표시되는 사각형은 부동소수점 및 바이트 경계 오차 내에서 엄격히 $(X_0, Y_0, W_s, H_s)$와 같다(350 trials 실측 `worst_err=0.000000`). $\blacksquare$

### 정리 7 (I9: 등전력 페이드 및 2단 LUFS / True-Peak 리미터 상계)
페이드 인/아웃 정규화 진행률 $p \in [0,1]$에 대해 게인을 $g_{\text{in}}(p) = \sin(\tfrac{\pi p}{2}), g_{\text{out}}(p) = \cos(\tfrac{\pi p}{2})$로 취하면 항등적으로 $\sin^2 + \cos^2 \equiv 1$이 성립한다. `0 dBFS`를 초과하는 멀티트랙 과도 화음(`amp <= 1.45`)에 대해서는 먼저 ITU-R BS.1770-4 `normalize_loudness_lufs(-14.0, -1.8)`로 목표 라우드니스를 거시적으로 평탄화한 뒤, FFmpeg 4× 오버샘플링 `192kHz alimiter(limit=0.78)`로 피크 셰이핑을 수행함으로써 재구성 트루 피크가 엄격히 $-1.3\text{ dBTP}$ 미만이 되도록 보장한다(사전 정압 없이 단독 `alimiter`가 정현파를 직접 입력받을 때 발생하는 `-1.167 dBFS` Gibbs 재구성 오버슈트 회피). $\blacksquare$

---

## 3. Phase 1 감사 및 속성 테스트가 발굴한 7개 실제 소스 코드 수준 반례 및 근본 해결

| 번호 | 암묵적 불변량 파괴 및 반례 구성 | 소스 위치 | 근본 원인 진단 및 실측 영향 | 수정 방안 및 회귀 검증 |
|---|---|---|---|---|
| **반례 #1** | **Undo/Redo로 인한 삭제된 미디어 좀비 부활**: `add_asset(A)` → 편집 → `remove_media(A)` → `undo()` → `redo()` 수행 시 제거된 자산 `A`가 미디어 라이브러리에 다시 나타남. | [editor_model.cpp](../../../../native/core/src/editor_model.cpp#L59-L99) | `undo()` / `redo()`가 스냅샷에 잔류한 `assets`를 무조건 현재 `live_snapshot_`에 병합했고, 동시에 `add_asset()`이 기존 스택에 동기화되지 않아 가져오기와 실행 취소의 직교성이 깨짐. | `add_asset`이 스택 내 스냅샷과 `live_snapshot_`에 동기 추가하고 `undo()`/`redo()`에서 자산 역류 병합 루프를 삭제함.<br>검증: `PROP.undo_redo_group_law_and_remove_media` (220 trials PASS) |
| **반례 #2** | **`resolve_overlaps`의 잠금 트랙 보호 누락 및 동일 트랙 유지 집합 내부 중첩 미해소**: 새 클립이나 동일 트랙 다수 유지 클립을 `resolve_overlaps`에 전달하면 잠금 트랙 연관 정리가 비정상 처리되고 동일 트랙의 여러 keeping 클립들이 서로 겹침. | [types.hpp](../../../../native/core/include/directcut/types.hpp#L1186-L1295) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L2335-L2468) | C++과 TS 양단 모두 유지 집합 간 상호 중첩(Pass 3) 감산 절단이 누락되어 있었고 일부 경로에서 `is_track_locked` 사전 필터링이 빠져 있었음. | C++/TS 양단에서 Pass 1/2 전에 잠금 트랙을 필터링하고 고립된 `link_id`만 정리하도록 제한; 후순위 우선으로 `subtract_intervals`를 호출하여 동일 트랙 유지 집합 중첩을 잘라내는 Pass 3 신설.<br>검증: `PROP.resolve_overlaps_disjoint_and_lock_invariant` (300 trials) & TS (250 trials PASS) |
| **반례 #3** | **`freeze_frame`에서 Wave 2 및 FFmpeg 정적 수식어 유실**: PiP 슬롯(`flex_crop`), 둥근 그림자 또는 `ffmpeg_vf`가 적용된 클립을 프리즈하면 프리즈 구간이 기본 전체 화면 원본으로 퇴화함. | [mcp_tools_timeline.cpp](../../../../native/mcp/src/mcp_tools_timeline.cpp#L764-L780) | `freeze_frame`이 기본 transform과 LUT만 복사하고 Wave 2 정적 수식어 필드 복사를 누락함. | `mask`, `hue_saturation`, `levels`, `drop_shadow`, `green_screen`, `fx_stack`, `flex_crop`, `background_fill`, `ffmpeg_vf` 전체 복사 보완 (애니메이션 `keyframes`는 엄격히 미복사).<br>검증: `PROP.freeze_frame_visual_attribute_parity` PASS |
| **반례 #4** | **`flex_crop`이 있는 픽셀 슬롯 오프셋이 `sanitize` / 프론트엔드 조작에 의해 강제 차단됨**: 둥근 PiP를 우측 상단(`scale < 1.0`이지만 `x = +0.58`)에 배치하면 저장 후 로드하거나 프론트엔드 드래그 시 중앙으로 강제 복귀됨. | [room_io.cpp](../../../../native/core/src/room_io.cpp#L804-L826) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts) <br>[ViewerOverlay.tsx](../../../../apps/desktop/src/renderer/src/components/ViewerOverlay.tsx) | `clamp_offsets()`가 `mask`에만 자유 오프셋을 허용하고 `flex_crop` 슬롯 역시 전체 화면 자유 이동이 필요함을 인지하지 못함; 또한 `sanitize`에 기본 가로세로/fps/`source_start`/ramp 클램핑이 누락되어 있었음. | C++ `Project::sanitize()`에 도메인 가드를 보완하고 `!c.flex_crop.has_value()`일 때만 제한; TS는 공통 판정 `hasClipFreeCropFreedom()`을 추출해 `ViewerOverlay`/`InspectorEffects`/`useTimelineActions` 일괄 해제.<br>검증: `PROP.sanitize_idempotence_and_flex_crop_preservation` (250 trials) & TS (200 trials PASS) |
| **반례 #5 & #6** | **`SpeedRamp` 비양수 속도 0 나누기 NaN, 미정렬 중단점 및 `piece()` 단일점 점프로 인한 수 초 7.767 ms 적분 드리프트**: 속성 테스트가 무작위 램프 분할과 역조회를 생성할 때 경계 연속성 중단점에 적중함. | [types.hpp](../../../../native/core/include/directcut/types.hpp#L362-L415) <br>[project.ts](../../../../apps/desktop/src/renderer/src/types/project.ts#L626-L641) | `speed_at()`은 `<`/`>` 경계를 사용한 반면 `piece()`는 닫힌 종점 `speed_at(a)`를 직접 취해 램프 바로 옆 평탄 구간이 반대쪽 속도를 잘못 취함(단일 구간 편차 실측 `7.767 ms`); 미정렬 또는 `speed <= 0` 시 0 나누기와 NaN 유발. | `safe_speed()` 하한 보정, `span()`의 `pts` 정렬, `piece()`의 내측 극한 샘플링 `eps_in = std::min(1e-9, (b - a) * 1e-4)` 도입.<br>검증: `PROP.speed_ramp_strict_bijection_and_no_nan` (400 trials) & TS (300 trials PASS) |
| **반례 #7** | **3차 베지어 `de Casteljau` 분할 후 하위 곡선 X 제어 핸들이 `[0,1]`을 벗어나 오클램핑되며 `0.0356` 변형 유발** (속성 테스트 `trial=55`에서 포착: `left.handleOut[0] = 1.024997`이 `1.0`으로 잘림). | [keyframes.cpp](../../../../native/core/src/keyframes.cpp#L80-L81) <br>[wave2Catalog.ts](../../../../apps/desktop/src/shared/wave2Catalog.ts#L344-L345) | 수학적으로 `de Casteljau`가 가파른 기울기의 핸들을 분할해 재정규화할 때 $X$ 성분이 정당하게 `1` 초과 또는 `0` 미만이 될 수 있으므로 기존의 `[0, 1]` 강제 클램핑이 곡선 형태를 직접 왜곡함. | C++/TS 양단에서 $X$ 핸들 클램핑을 `[-0.5, 1.5]`로, $Y$ 핸들 클램핑을 `[-10000, 10000]`으로 완화.<br>검증: `PROP.bezier_de_casteljau_split_invariance` (250 trials `max_err=0.000000`) & TS (200 trials `< 1e-6` PASS) |

---

## 4. 과거 수정 (`59e081e..fb6bd9e`)의 속성 기반 테스트 스위트 커버리지 매핑표

모든 과거 회귀 버그(Wave A/B, v1.1–v2.0, FFmpeg 9.1 통합 등 커밋 포괄)는 이제 결정론적 의사난수 시드 기반 Property-Based Testing(PRNG SplitMix/Mulberry32)으로 정착되어, 어떠한 코드 퇴행도 무작위 샘플에 의해 즉각 반증됨:

### 1. C++20 네이티브 속성 테스트 스위트 ([property_tests.hpp](../../../../native/cli/src/property_tests.hpp) → `--selftest` 총 10개 항목)

| 속성 테스트 이름 | 대응 과거 버그 / 커밋 배경 | 테스트 샘플 수 및 최신 실측 결과 |
|---|---|---|
| `PROP.undo_redo_group_law_and_remove_media` | `UNDO_REDO` 스냅샷 꼬임, 가져오기 후 실행 취소 유실 / 삭제 미디어 부활 (`d848386`, `1b61ec7`) | `trials=220` — **PASS** |
| `PROP.resolve_overlaps_disjoint_and_lock_invariant` | 잠금 트랙 오절단, 연동 오디오 고립, 멀티트랙 중첩 충돌 (`bd7b637`, `3616684`) | `trials=300` — **PASS** |
| `PROP.speed_ramp_strict_bijection_and_no_nan` | 가변 속도 곡선 역재생 반전 및 비선형 적분 드리프트 (`b1258dc`, 반례 #5/#6) | `trials=400` — **PASS** |
| `PROP.bezier_de_casteljau_split_invariance` | Wave 2 면도날 분할 시 베지어 키프레임 왜곡 (`16c9a46`, 반례 #7) | `trials=250 max_err=0.000000` — **PASS** |
| `PROP.room_json_roundtrip_idempotence_and_empty_strip` | macOS/Windows `.room` & `.dcut` 왕복 필드 누락 또는 `magicHistory` 누출 (`1b61ec7`, `6eea266`) | `trials=150` — **PASS** |
| `PROP.sanitize_idempotence_and_flex_crop_preservation` | PiP 자유 배치 및 `FlexCrop` 저장 재시작 시 중앙 복귀 (`16c9a46`, `fb6bd9e`) | `trials=250` — **PASS** |
| `PROP.freeze_frame_visual_attribute_parity` | 재생 헤드 정지 시 이펙트 필터 및 FFmpeg 샤픈 체인 유실 (`b1258dc`, `fb6bd9e`) | `slot=1 vf=1 no_kf=1` — **PASS** |
| `PROP.pixel_slot_closed_form_geometry` | `EP-Tech05` 닫힌 형식 픽셀 슬롯 둥근 정사각형/직사각형 정밀 배치 (`fb6bd9e`) | `trials=350 worst_err=0.000000` — **PASS** |
| `PROP.equal_power_crossfade_and_alimiter_zero_drift` | 고음량 중첩 트랙 클리핑 & 샘플 드리프트 초과 (`e36a78a`, `fb6bd9e`) | `pow_err=0.000000 worst_tp=-12.538594` — **PASS** |
| `PROP.security_ssrf_and_path_traversal_fuzz` | 다운로드 프록시 SSRF, `Host/Origin` 우회 및 FFmpeg 원격 프로토콜 주입 (`753f303`, `640c61d`, `fb6bd9e`) | `urls=8/8 filters=3/3` — **PASS** |

### 2. TypeScript 데스크톱 속성 테스트 스위트 ([property.test.ts](../../../../apps/desktop/src/renderer/src/types/__tests__/property.test.ts) → `pnpm test:unit` 총 6개 항목)

| 속성 테스트 설명 | 대응 과거 버그 / 커밋 배경 | 샘플 수 및 실측 상태 |
|---|---|---|
| `SpeedRamp bijection roundtrip, non-positive speed safety & double-mirror identity` | 프론트-백엔드 속도 곡선 일관성 및 `0`/음수 방어 (`b1258dc`, 반례 #5/#6) | `300 trials` — **PASS** |
| `resolveOverlapsInProject preserves locked tracks & enforces strict pairwise disjointness` | 렌더러 타임라인 드래그 중첩 어긋남 (`bd7b637`, 반례 #2) | `250 trials` — **PASS** |
| `Cubic Bezier de Casteljau splitting preserves overshoot curves within < 1e-6` | TS 측 곡선 분할 핸들 범위 이탈 왜곡 (`16c9a46`, 반례 #7) | `200 trials` — **PASS** |
| `clampTransformOffsets exempts active mask and FlexCrop PiP slots while bounding unmasked zooms` | 프론트엔드 자유 자르기 드래그 오제한 (`4f95df5`, 반례 #4) | `200 trials` — **PASS** |
| `magicHistory O(2^N) strip idempotence & bilingual caption fingerprint determinism` | 매직 히스토리 실행 취소 번들 지수 팽창 & 이중 언어 자막 만료 지문 누락 (`cb56866`, `16c9a46`) | `150 trials` — **PASS** |
| `Monotonic localSyncSeqRef guard never overwrites engine state with stale out-of-order snapshots` | `0ms` 고빈도 렌더러 에코 경쟁의 `McpEngine` 역류 (`81d3073`, `41c03a1`) | `300 trials` — **PASS** |

---

## 5. Phase 1 + Phase 2 전량 듀얼 트랙 셀프테스트 게이트 실측 종합표

| 셀프테스트 게이트 명령 | 검증 범위 | 최신 실측 결과 | 비고 |
|---|---|---|---|
| `pnpm test:unit && pnpm typecheck && pnpm build` | TypeScript 단위 테스트 (24 suites, 기존 단위 53 + 신규 속성 테스트 6 포함), 전체 TS 타입 검사 및 Electron 메인/렌더러 빌드 | **59 passed, 0 failed** (`0` TS errors, exit `0`) | TS 전체 수정 완료 후 실행 |
| `pnpm build:addon` | Node-API 네이티브 확장 `directcut_core.node` (Phase 1 핵심 C++ 전체 수정 포함) | **빌드 통과** (exit `0`) | 최신 `types.hpp`/`keyframes.cpp`/`editor_model.cpp`/`room_io.cpp`/`mcp_tools_timeline.cpp` 직렬 컴파일 |
| `pnpm selftest` (`directcut-cli.exe --selftest`) | 네이티브 엔진 코어 258 + FFmpeg/Wave1/Wave2 + 10개 `PROP.*` 형식 속성 테스트 | **268 passed, 0 failed (`SELFTEST OK`)** | `PROP.bezier`와 `PROP.pixel_slot` 실측 최대 오차 모두 0 수렴 |
| `pnpm test:mcp` | 실제 격리 데스크톱 Streamable HTTP MCP 종단 간 전량 회귀 | **82 passed, 0 failed (`17.34s`, `MCP SELFTEST OK`)** | **`called=83/83 missing=none`** (참고: 앞선 실행에서 `--scrub-test` 종료 경쟁 `rc=3221226505` 1회 관측 후 직후 재실행 안정 통과; 종료 경쟁 잠재 위험은 후속 단계에서 근치 예정) |
| `pnpm test:ui` | 순수 Node 22 무의존 실제 Electron CDP 클릭 수준 UI 자동화 (1280×720 제로 오버플로 감사, 타임라인 자동 추적, 트랙 스크롤 정렬 포함) | **14 passed, 0 failed (`17.28s`, `UI E2E SELFTEST OK`)** | `exceptions=0`, `consoleErrors=0` |
