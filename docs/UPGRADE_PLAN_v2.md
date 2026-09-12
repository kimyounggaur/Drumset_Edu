# 🥁 드럼 비트(Drumset_Edu) 개선·보완 바이브코딩 프롬프트 v2

> **대상 저장소** `github.com/kimyounggaur/Drumset_Edu` · 기준 커밋 `094717c` (2026-06-12)
> **분석일** 2026-09-11 · **대상 에이전트** Claude Code, Cursor (다른 코딩 에이전트도 그대로 사용 가능)
> **원본 설계** `드럼세트_연주_웹앱_최종_바이브코딩_프롬프트.md`의 구조를 계승한다. 실제 구현을 헤드리스 브라우저로 실행·계측해 결함을 확정하고, 그 근거 위에 다음 단계 작업을 설계했다.

---

## 목차

- 0. 이 문서 사용법
- 1. 진단 리포트 (실측 근거)
- 2. 공통 강제 규칙 — `CLAUDE.md`
- 3. Phase 로드맵
- 4. Phase 0 ~ 10 복사용 프롬프트
- 5. 최종 QA 체크리스트
- 부록 A 실측 원자료 · B 판정창 수치표 · C PHOTO_KIT 보정값 · D 드럼 기보 키 · E 신규 그루브 12종 · F MIDI 노트 맵 · G selftest 케이스 목록 · H 파일 분할 전환 기준

---

## 0. 이 문서 사용법

### 0.1 진행 절차

1. 이 파일을 저장소에 `docs/UPGRADE_PLAN_v2.md`로 커밋한다.
2. **Phase 0**을 먼저 실행해 `CLAUDE.md`(Cursor는 `.cursor/rules/drumbeat.mdc`)와 selftest 하네스를 만든다. 이후 모든 Phase는 이 규칙과 테스트 위에서 진행된다.
3. Phase 1부터 **한 번에 한 Phase만** 에이전트에 붙여넣는다. 프롬프트 블록(````markdown로 감싼 부분)을 통째로 복사한다.
4. 에이전트는 Phase 끝에서 **반드시 멈추고** §2의 보고 양식으로 보고한다. 사람이 수용 기준을 확인한 뒤 다음 Phase로 넘어간다.
5. Phase마다 브랜치 `upgrade/pN-<slug>`를 만들고, 검증 후 `main`에 병합해 Vercel 프리뷰를 확인한다.

### 0.2 표기

| 표기 | 의미 |
|---|---|
| `F01`~`F33` | 진단 ID (§1.4) |
| `T1.3` | selftest 케이스 ID, `K3.1`은 "알려진 문제" 케이스(해당 Phase에서 PASS로 전환) |
| 🔒 | 변경 금지 |
| 🧪 | 자동 검증 |
| 👀 | 사람이 눈·귀로 확인 |

문서의 코드 스니펫은 **동작·수치·경계 조건을 고정하기 위한 기준 구현**이다. 변수명은 기존 코드에 맞춰 조정해도 되지만 동작, 수치, 검증 조건은 바꾸지 않는다.

### 0.3 우선순위 원칙

1. **P0 교육 신뢰성** — "정확히 치면 맞고, 틀리면 틀린다"가 성립해야 교육 앱이다 (Phase 1~2)
2. **P1 사용 가능성** — 모바일·히트존·성능 (Phase 3~4)
3. **P2 학습 기능 확장** — 연습 도구·악보·전자드럼·콘텐츠·기록 (Phase 5~9)
4. **P3 배포 품질** — 접근성·오프라인·배포 설정 (Phase 10)

---

## 1. 진단 리포트

### 1.1 한 줄 총평

뼈대는 탄탄하다. 단일 `hitPiece()` 입력 진입점, 오디오 클록 룩어헤드 스케줄러, 에셋 0개로도 동작하는 fallback, 그루브 데이터 자동 검증까지 원본 설계 원칙이 코드에 살아 있다.
그러나 **교육용 앱의 신뢰를 결정하는 판정 정확도가 흔들리고**(따라하기 메트로놈 120ms 어긋남, 16분음표 정중앙 타격이 PERFECT), **모바일 가로 화면에서 핵심 모드인 그루브 배우기는 사실상 연주가 불가능하며**, **악보·강약·연습 도구·전자드럼 같은 드럼 교육의 핵심 축이 비어 있다.**

### 1.2 분석 대상 요약

| 항목 | 내용 |
|---|---|
| 구조 | `index.html` 단일 파일 3,318줄 (HTML+CSS+JS 158KB), `assets/img/kit-flat.png` 1,448×1,086 (1.92MB), `assets/sfx/` 비어 있음 |
| 모드 | 자유 연주(메트로놈·녹음·루프·패턴 저장), 그루브 배우기(들어보기·따라하기 70/85/100%), 리듬 게임(어프로치 링·판정·등급·악기별 분석) |
| 콘텐츠 | 그루브 12개 (입문·초급·중급·고급 각 3), 4/4 전용 |
| 입력 | 숫자키 1~0 (숫자열·넘패드), 캔버스 멀티터치, 세로 화면 10키 패드 |
| 오디오 | DrumSynth 합성음 10종 (샘플이 있으면 대체), 채널 게인 3개, 악기당 폴리포니 6 |
| 저장 | localStorage `drumbeat.v1.*` (설정·기록·패턴) |

**클래스 지도** (라인은 커밋 `094717c` 기준)

| 클래스/함수 | 라인 | 역할 |
|---|---|---|
| `ASSETS` `KIT` `PHOTO_KIT` `CONFIG` | 527–604 | 데이터 단일 소스 |
| `AssetLoader` | 639 | 에셋 로딩·fallback 리포트 |
| `AudioEngine` | 691 | AudioContext·게인 채널·폴리포니 |
| `DrumSynth` | 789 | 합성 레시피 10종 + 메트로놈 클릭 |
| `Metronome` | 945 | 룩어헤드 클릭 스케줄러 |
| `LoopScheduler` | 990 | 그루브·녹음 패턴 자동 재생 |
| `GROOVES` / `GrooveLibrary` | 1068 / 1145 | 그루브 DSL·검증·노트 생성·추천 |
| `ProgressManager` | 1232 | 기록·설정·패턴 저장 |
| `KitRenderer` | 1279 | 벡터/사진 렌더·히트테스트·타격 애니메이션 |
| `ParticleSystem` | 1696 | 타격·판정 파티클 |
| `hitPiece()` | 1839 | 모든 연주 입력의 단일 진입점 |
| `InputController` | 1870 | 키보드·포인터 |
| `ScoringSystem` | 1915 | 점수·콤보·정확도·등급 |
| `NoteManager` | 1991 | 노트·판정·어프로치 링 |
| `Recorder` | 2131 | 녹음·루프·패턴 |
| `SequencerUI` / `GuideMode` | 2228 / 2289 | 스텝 그리드·들어보기·따라하기 |
| `GrooveSelectUI` | 2422 | 그루브 선택 화면 |
| `GameStateManager` | 2588 | 상태 전환 |
| `startGame` `updateCountdown` `finishGame` | 2695–2744 | 게임 흐름 |
| `UIManager` | 2749 | DOM 바인딩·HUD·결과·모달·패드 |
| `CalibrationTool` | 3067 | `?debug=1` 히트존 보정 |
| `layout` `frame` `boot` | 3169–3315 | 레이아웃·메인 루프·부팅 |

**보존할 강점** (어떤 Phase에서도 퇴행 금지)

1. `hitPiece()` 단일 입력 진입점
2. `AudioContext.currentTime` 기준 룩어헤드 스케줄링
3. 에셋 0개로도 완전 동작하는 fallback과 콘솔 리포트
4. `GrooveLibrary._normalize()` 자동 검증 (길이·문자·난이도별 동시 타격 제한)
5. `?debug=1` 히트존 보정 도구
6. `AudioContext.suspend()` 기반 일시정지 (게임 시계 동결)

### 1.3 검증 방법

| 방법 | 내용 |
|---|---|
| 실행 | 헤드리스 Chromium(Playwright) + 로컬 서버. 뷰포트 1440×900, 1366×768, 844×390, 390×844 |
| 스크린샷 | 홈, 자유 연주(벡터/사진 + 히트존 오버레이), 선택, 가이드, 게임, 모달, 모바일 세로·가로 17장 |
| 동작 계측 | 페이지 안에서 함수 후킹 — 클릭 예약 시각, 판정 결과, 재생 지연, 함수 호출 횟수, 히트테스트 격자 샘플링 |
| 이미지 측정 | OpenCV HoughCircles로 `kit-flat.png`의 드럼 헤드·심벌 중심과 반지름 측정, 오버레이로 육안 확인 |
| 수치 재현 | 판정창 로직을 Node로 복제해 12개 그루브 전수 계산, 신규 그루브 12종 검증 |

### 1.4 발견 사항

심각도: 🔴 교육 신뢰성·핵심 기능 손상 · 🟠 사용성·품질 저하 · 🟡 개선 기회

**A. 타이밍·판정**

| ID | 심각도 | 증상 | 근거 | 원인 위치 | Phase |
|---|---|---|---|---|---|
| F01 | 🔴 | 따라하기에서 메트로놈이 노트 그리드보다 **120ms 빠르다**. 카운트인 4박 동안은 클릭이 120ms 간격으로 두 번씩 난다. 메트로놈만 정확히 따라 쳐도 PERFECT를 받을 수 없다 | 실측(♩=70): 클릭 위상 0ms×4, −120ms×5 / 클릭 간격 120·737ms 반복 | `GuideMode.follow()`의 카운트인은 `now+0.2`, `Metronome.start()`는 `now+0.08`에서 독립 시작 | P1 |
| F02 | 🔴 | 리듬 게임 첫 노트를 조금 일찍 치면 입력이 버려지고 MISS가 된다 | 실측: −38ms 타격 → 하이햇·킥 모두 MISS | `updateCountdown()`이 `now ≥ t0`인 프레임에서야 판정을 켠다. `gameCountdown` 상태의 `hitPiece()`는 판정 호출 자체를 하지 않는다 | P1 |
| F03 | 🔴 | 판정창이 고정 ms라 음 간격을 무시한다. **두 음 사이 정중앙(리듬을 틀린 타격)이 히트로 인정된다** | 계산(부록 B): 16비트 그루브 정중앙 → 게임 GREAT, 따라하기 PERFECT. 12개 중 8개 그루브에서 정중앙이 게임 GOOD 이상, 따라하기는 9개 | `CONFIG.windows` 고정 60/120/180ms, `practiceWindowMult` 1.6 무제한 적용 | P1 |
| F04 | 🟠 | 오타(잘못된 악기·여분 타격)에 기록·피드백·페널티가 없다 | 실측: 100ms마다 10키를 모두 누르는 봇 → MISS 0, 최대 콤보 96/96 (정확도 53.8%, D) | `judgeHit()`에서 매칭 실패 시 `return null` (프리 히트) | P1 |
| F05 | 🟠 | 입력 시각이 핸들러 실행 시점의 `currentTime`이다. 이벤트 `timeStamp`와 출력 지연이 반영되지 않고, 보정 슬라이더는 ±100ms(블루투스 지연 커버 불가)에 방향 설명이 없다 | 코드: `getOutputTimestamp`·`outputLatency` 사용 0건 | `NoteManager.nowMs()`, 설정 모달 | P1 |
| F06 | 🟠 | 게임 모드는 카운트인 뒤 무음이다. 메트로놈·가이드 사운드 선택지가 없어 템포 기준 없이 시각 링만 보고 친다 | 코드: `startGame()`이 클릭 5개만 예약 | `startGame()` | P1 |
| F07 | 🟠 | 일시정지를 풀면 재진입 카운트 없이 즉시 재개된다 | 코드 | `resumeGame()` | P1 |
| F08 | 🟠 | 탭 전환·백그라운드 처리가 없다. 게임 중 탭을 옮기면 노트가 일괄 MISS가 되고, 백그라운드 타이머 지연 후 스케줄러가 지난 이벤트를 몰아서 재생한다 | 코드: `visibilitychange` 0건, 스케줄러에 지난 이벤트 건너뛰기 로직 없음 | 전역, `Metronome._tick` `LoopScheduler._tick` | P1 |

**B. 녹음·스케줄러·저장**

| ID | 심각도 | 증상 | 근거 | 원인 위치 | Phase |
|---|---|---|---|---|---|
| F09 | 🔴 | 메트로놈 ON 녹음은 길이를 마디 단위로 반올림(내림 포함)해서, 잘린 꼬리 음이 **다음 루프 첫 박을 밀어낸다** | 실측: 1마디(2,000ms) 루프에 2,300ms 이벤트 포함 → 2·3번째 루프 첫 킥이 210·181ms 늦게 재생 | `Recorder.stopRecord()` 반올림, `LoopScheduler`에 이벤트 정규화 없음 | P2 |
| F10 | 🟠 | 녹음 시작이 메트로놈 다운비트에 맞춰지지 않아 루프가 박과 어긋난 위상으로 반복된다 | 코드 | `Recorder.toggleRecord()` | P2 |
| F11 | 🟠 | 13번째 저장부터 패턴 이름이 "패턴 13"으로 중복되고, 12개 초과 시 가장 오래된 패턴을 말없이 삭제한다. 개별 삭제·이름 변경 UI가 없다 (`deletePatterns()` 미사용) | 코드 | `ProgressManager.savePattern()` | P2 |
| F12 | 🟡 | 정지해도 이미 예약된 메트로놈 클릭은 취소할 수 없다 (클릭 노드를 추적하지 않음) | 코드 | `DrumSynth.click()` | P1 |
| F13 | 🟡 | localStorage 스키마 이전(migration)·백업이 없고, `AudioContext` 상태 변화(iOS 인터럽트)를 처리하지 않는다 | 코드: `statechange` 0건 | `ProgressManager`, `AudioEngine` | P2 |

**C. 히트존·레이아웃·모바일**

| ID | 심각도 | 증상 | 근거 | 원인 위치 | Phase |
|---|---|---|---|---|---|
| F14 | 🔴 | 사진 스킨 히트존 `PHOTO_KIT`이 `kit-flat.png`와 맞지 않는다. 현재값이 실제보다 스네어 y +0.111(아래), 플로어탐 x −0.041·y +0.104, 스몰탐 y −0.065·미들탐 y −0.048(위)로 어긋나 있고, 킥 존은 스플래쉬 뒤에 숨어 있다 | OpenCV 실측(부록 C). 유효 터치 면적 킥 37%, 미들탐 43% | `PHOTO_KIT` | P3 |
| F15 | 🟠 | 벡터 모드 킥의 유효 터치 면적이 58%다 (탐에 가려짐). 그려진 페달은 히트존이 아니다 | 격자 샘플링(1440×900) | `KitRenderer.hitTest()` | P3 |
| F16 | 🔴 | 모바일 가로(844×390) 그루브 배우기에서 가이드 패널 `min-height:240px`가 화면의 62%를 차지해 **드럼세트가 235×147px로 축소**된다. 터치 연주가 불가능한 수준 | 뷰포트 실측 | `#panel-guide` CSS, `layout()` | P3 |
| F17 | 🟠 | 세로(390×844)에서 라이드가 화면 밖으로 잘린다 (오른쪽 끝 392px > 390px). 라이드 원이 기준 프레임을 넘기 때문 (x+r = 1.015) | 실측 | `layout()`이 0~1 프레임만 맞춤 | P3 |
| F18 | 🟠 | 세로 화면에서 32스텝 시퀀서의 40%가 가려지고(scrollWidth 599 / clientWidth 360), 플레이헤드 자동 스크롤이 없다 | 실측 | `SequencerUI` | P3 |
| F19 | 🟠 | 자유 연주 툴바가 세로에서 3줄(186px), 가로에서 2줄로 줄바꿈되어 연주 영역을 잠식한다 | 실측 | `.topbar` | P3 |
| F20 | 🟡 | '킥드럼' 라벨이 탐·페달과 겹치고, '크래쉬 18"' 라벨이 라이드 위에 그려진다 | 스크린샷 | `KitRenderer._drawLabel()` | P3 |
| F21 | 🟡 | 홈 히어로 PNG의 흰 배경이 크림색 배경 위에 사각형으로 드러난다. 홈·선택 화면 뒤에서도 캔버스가 매 프레임 렌더링된다 | 스크린샷, 코드 | `#home-hero`, `frame()` | P3·P4 |

**D. 성능·로딩·오디오**

| ID | 심각도 | 증상 | 근거 | 원인 위치 | Phase |
|---|---|---|---|---|---|
| F22 | 🟠 | 부팅할 때마다 404 요청이 13건 발생한다 (샘플 10, 스킨 2, favicon) | 네트워크 실측 | `ASSETS`, `<head>` | P4 |
| F23 | 🟠 | 1.92MB PNG 로딩을 기다린 뒤에야 홈이 뜬다. WebP q80로 바꾸면 86KB(1,448px) · 48KB(1,000px) | 변환 실측 | `boot()` | P4 |
| F24 | 🟠 | 게임 중 프레임당 `getComputedStyle` 47회(초당 약 2,800회), 러그·드럼 전체를 매 프레임 다시 그린다 | 후킹 실측 | `_drawLabel`, `NoteManager.draw` 등 | P4 |
| F25 | 🟡 | 마스터 리미터가 없어 다중 동시 타격 시 클리핑 위험이 있다 | 코드: `DynamicsCompressor` 0건 | `AudioEngine.init()` | P4 |
| F26 | 🟡 | Pretendard를 CSS에 선언만 하고 불러오지 않아 OS별 폴백 폰트로 표시된다 | 코드 | CSS `--font` | P4 |

**E. 교육 콘텐츠·기능**

| ID | 심각도 | 증상 | 근거 | 원인 위치 | Phase |
|---|---|---|---|---|---|
| F27 | 🔴 | 표준 드럼 악보와 카운팅(1 e & a) 표시가 없다. 스텝 그리드만으로는 악보 읽기 교육이 불가능하다 | 기능 부재 | — | P6 |
| F28 | 🟠 | 4/4가 8곳에 하드코딩되어 있다 (라인 948·1043·1150·1172·2166·2248·2540·3204). 오픈 하이햇이 없다 | 코드 | 여러 곳 | P6 |
| F29 | 🟠 | 강약(악센트·고스트)을 입력할 방법이 없는데 팁은 "고스트는 살짝"을 요구한다. 입력 장치와 학습 목표가 맞지 않는다 | 코드: 판정에 세기 미반영 | `funk-ghost` 팁, `judgeHit()` | P7 |
| F30 | 🟠 | 연습 도구가 부족하다. 속도는 3단계뿐이고 점진 템포업·구간 반복·파트 뮤트가 없다. 결과 화면에서 '다시'를 누르면 연습 속도가 100%로 초기화된다 | 코드: `GuideMode.enter()`의 `speed = 1` | `GuideMode` | P5 |
| F31 | 🟠 | 전자드럼(MIDI) 입력을 지원하지 않는다 | `requestMIDIAccess` 0건 | — | P7 |
| F32 | 🟡 | 그루브가 12개뿐이고 사용자 제작·공유가 불가능하다. 설명 오류: `tom-fill`·`full-kit`의 "마지막 마디 필인"은 실제로 4마디 3·4박(2박) 필인이고, `shuffle`의 "셔플 필"은 필인이 아니라 그루브다 | 데이터 검증 | `GROOVES` | P8 |
| F33 | 🟡 | 기록은 그루브별 최고점뿐이라 연습 시간·추이·약점이 쌓이지 않는다. 모달 접근성(role·포커스), PWA·오프라인, 자동화 테스트가 없다 | 코드 | — | P0·P9·P10 |

### 1.5 판정창 실측 요약 (F03 근거)

"같은 악기의 연속 두 음 사이 정중앙"은 리듬을 반 칸 틀린 타격이다. 교육 앱이라면 이 타격은 MISS여야 한다.

| 그루브 | ♩ | 가장 촘촘한 악기 | 최소 간격(ms) | 정중앙 오차(ms) | 현재 게임 | 현재 따라하기 | Phase 1 이후 |
|---|---|---|---|---|---|---|---|
| sixteen-groove | 84 | 하이햇 | 178.6 | 89.3 | **GREAT** | **PERFECT** | MISS |
| shuffle | 100 | 하이햇 | 200.0 | 100.0 | **GREAT** | **GREAT** | MISS |
| money-beat | 88 | 하이햇 | 340.9 | 170.5 | GOOD | GREAT | MISS |
| money-var | 92 | 하이햇 | 326.1 | 163.0 | GOOD | GREAT | MISS |
| crash-eight | 96 | 하이햇 | 312.5 | 156.2 | GOOD | GREAT | MISS |
| ride-splash | 92 | 라이드 | 326.1 | 163.0 | GOOD | GREAT | MISS |
| tom-fill | 100 | 하이햇 | 300.0 | 150.0 | GOOD | GREAT | MISS |
| funk-ghost | 96 | 하이햇 | 312.5 | 156.2 | GOOD | GREAT | MISS |
| full-kit | 108 | 하이햇 | 277.8 | 138.9 | GOOD | GREAT | MISS |
| hihat-eighths | 76 | 하이햇 | 394.7 | 197.4 | MISS | GOOD | MISS |
| first-beat | 70 | 킥 | 1714.3 | 857.1 | MISS | MISS | MISS |
| alt-hands | 72 | 하이햇 | 833.3 | 416.7 | MISS | MISS | MISS |

"Phase 1 이후" 열은 부록 B의 적응형 판정창 공식을 24개 그루브(기존 12 + 신규 12) × 속도(0.7·1.0) × 배율(게임 1.0·연습 1.6) 전 조합에 적용해 검증한 결과다.

### 1.6 뷰포트 실측 요약 (F16~F19 근거)

| 뷰포트 | 화면 | 드럼세트 크기 | 비고 |
|---|---|---|---|
| 844×390 가로 | 그루브 배우기 | **235×147px** | 가이드 패널 240px (62%) |
| 390×844 세로 | 자유 연주 | 382×239px | 툴바 186px · 패드 134px · 라이드 오른쪽 끝 392px |
| 390×844 세로 | 그루브 배우기 (32스텝) | 382×239px | 그리드 599px 중 360px만 보임 |
| 1366×768 노트북 | 그루브 배우기 | 723×452px | 정상 |

---

## 2. 공통 강제 규칙 — `CLAUDE.md`

Phase 0에서 아래 블록을 저장소 루트 `CLAUDE.md`로 저장한다. Cursor는 같은 내용을 `.cursor/rules/drumbeat.mdc`에 넣고 맨 위에 front matter(`description: 드럼 비트 작업 규칙` / `alwaysApply: true`)를 붙인다. 이후 모든 Phase 프롬프트는 이 파일을 전제로 한다.

````markdown
# CLAUDE.md — 드럼 비트(Drumset_Edu) 작업 규칙

## 0. 프로젝트 한 줄
숫자키 1~0·터치·(Phase 7부터) 전자드럼 MIDI로 연주하며 드럼을 배우는 웹앱.
index.html 단일 파일, 빌드 없음, 더블클릭(file://) 실행 가능, Vercel 배포.

## 1. 🔒 절대 보존 (위반하면 즉시 되돌린다)
1. KIT 10개 악기의 keyLabel·codes·x·y·r·color·z 값과 1~0 키 매핑.
   레이아웃·겹침 문제는 layout()·LABEL_ANCHORS·HIT_EXTRA로 해결한다. (selftest T0.2 KIT 서명으로 감시)
2. 모든 연주 입력(키보드·터치·패드·MIDI)은 hitPiece()를 통과한다. 다른 경로로 소리를 내거나 판정하지 않는다.
3. 소리는 AudioContext 시계로 예약한다. setTimeout/setInterval은 스케줄러 tick과 UI 연출에만 쓴다.
   (Phase 1 이후) "예약 = ctx.currentTime, 표시·판정 = Clock.heardNow()" 규칙을 지킨다.
4. 에셋이 하나도 없어도 앱 전체가 동작한다(벡터 드럼 + 합성음). 새 외부 리소스(폰트·VexFlow)는 지연 로드하고, 실패하면 기존 기능으로 폴백한다.
5. file:// 실행을 깨지 않는다. <script type="module">과 fetch 필수 구조는 금지.
   Service Worker·Web MIDI처럼 http(s) 전용 기능은 기능 감지 후 조건부로만 켠다.
6. 데이터 단일 소스: CONFIG·KIT·PHOTO_KIT·GROOVES·(추가) HIT_EXTRA·LABEL_ANCHORS·DRUM_NOTATION·MIDI_PRESETS.
   새 수치는 CONFIG에 이름을 붙여 넣는다. 로직 안에 매직 넘버를 두지 않는다.
7. 판정·스케줄·변환 계산은 DOM과 오디오에 의존하지 않는 순수 함수로 작성하고 selftest 케이스를 함께 추가한다.

## 2. 코드 규칙
- 섹션 헤더 주석 형식을 유지한다: /* ===== 이름 — 역할 ===== */
  <script> 맨 위 "섹션 목차" 주석을 항상 최신으로 유지한다.
- 사용자 입력·가져온 JSON·공유 링크의 문자열은 textContent로만 출력한다. innerHTML에는 코드 상수만 넣는다.
- localStorage는 Storage 래퍼(Phase 2) 경유. 키는 drumbeat.v2.*, v1 키는 마이그레이션 원본으로 읽기만 한다.
- UI 문구: 한국어 해요체. 버튼 이름은 동작("저장", "다시 하기"). 에러는 원인과 해결을 한 문장으로.
- 새 설정은 ① 설정 모달 ② settings 기본값 ③ 마이그레이션 기본값 세 곳에 함께 추가한다.
- 렌더 루프 안에서 getComputedStyle·DOM 조회·배열 재생성을 하지 않는다 (캐시 사용).

## 3. 작업 절차
1. Phase 프롬프트 범위 밖의 기능은 수정하지 않는다. 필요해 보이면 보고서 "제안"에만 적는다.
2. 수정 전에 관련 섹션을 먼저 읽는다. 커밋은 작은 단위로 나눈다.
   커밋 메시지 형식: [P1] 따라하기 메트로놈 그리드 정렬 (F01)
3. 완료 조건
   ① index.html?selftest=1 에서 known이 아닌 케이스 전부 PASS
   ② 콘솔 에러 0 (의도된 fallback 로그 제외)
   ③ 1440×900 · 844×390 · 390×844 스크린샷 확인
   ④ 해당 Phase 수용 기준 전부 충족
4. 끝나면 멈추고 아래 양식으로 보고한다. 다음 Phase를 임의로 시작하지 않는다.

## 4. 보고 양식 (STOP & REPORT)
### Phase N 보고
- 해결한 진단 ID:
- 변경 요약 (섹션·함수 단위):
- selftest: 통과 n / 전체 n (새로 추가한 케이스 ID, known → PASS 전환 ID)
- 수용 기준: 항목별 [x] / [ ]
- 스크린샷·측정값:
- 남은 위험·미해결:
- 다음 Phase 전에 사람이 결정할 것:
````

---

## 3. Phase 로드맵

| Phase | 이름 | 해결 ID | 핵심 산출물 | 규모 | 선행 |
|---|---|---|---|---|---|
| 0 | 안전망 | F33(테스트) | CLAUDE.md, SelfTest 하네스, KIT 서명, 섹션 목차 | S | — |
| 1 | 타이밍·판정 정확도 | F01–F08, F12 | Clock, JudgeEngine, 적응형 판정창, 오타 집계, 자동 보정 마법사, 게임 반주, 재진입 카운트, 자동 일시정지, 세션 버스 | L | 0 |
| 2 | 녹음·패턴·저장 | F09–F11, F13 | 이벤트 정규화, 다운비트 녹음, 퀀타이즈, 패턴 보관함, Storage v2, 오디오 복구 배너 | M | 1 |
| 3 | 히트존·레이아웃·모바일 | F14–F21 | PHOTO_KIT 보정, 보조 히트존, 콘텐츠 경계 레이아웃, 가로 사이드 패널, 컴팩트 툴바, 라벨 앵커 | L | 0 |
| 4 | 성능·로딩·오디오 | F21–F26 | 에셋 매니페스트, WebP, 스프라이트 캐시·온디맨드 렌더, 리미터·리버브, 폰트 | M | 3 |
| 5 | 연습 도구 | F30 | 속도 슬라이더, 템포 트레이너, 구간 반복, 파트 역할(마이너스 원), 카운팅 행 | L | 1·2 |
| 6 | 박자·오픈 하이햇·악보 | F27, F28 | DSL v2(박자·오픈), 오픈 하이햇 합성·초크, VexFlow 악보 뷰, 범례 | L | 1·5 |
| 7 | MIDI 전자드럼 | F29, F31 | MidiInput, 프리셋·학습, 세기 분류, 강약 채점 | M | 1·6 |
| 8 | 그루브 확장·에디터·공유 | F32 | 단원 구조, 신규 12종(검증 완료), 에디터, JSON·링크 공유 | L | 6 |
| 9 | 학습 기록 | F33 | 세션 로그, 통계 화면, 오늘의 추천, 백업·복원 | M | 2·8 |
| 10 | 접근성·PWA·배포 | F33 | 모달 a11y, 대비 수정, 매니페스트·SW, vercel.json, README | M | 전체 |

```
P0 ──► P1 ──► P2 ──► P5 ──► P6 ──► P7
 │                           │
 └──► P3 ──► P4              └──► P8 ──► P9 ──► P10 (전체 완료 후)
```

P3·P4는 P1과 독립이라 병렬 브랜치로 진행해도 된다. 단, 병합 순서는 로드맵 번호를 따른다.

---

## 4. Phase별 복사용 프롬프트

### Phase 0 — 안전망

**목표**: 기능은 바꾸지 않고, 이후 모든 Phase의 회귀를 잡을 장치를 만든다.

````markdown
# [Phase 0] 안전망 — 규칙 파일 · selftest 하네스 · 기준선 고정

## 컨텍스트
Drumset_Edu(index.html 단일 파일 3,318줄)를 단계적으로 개선한다.
이번 Phase는 동작을 바꾸지 않고, 회귀를 잡을 장치만 만든다.
docs/UPGRADE_PLAN_v2.md §2의 규칙 블록을 CLAUDE.md로 저장한 뒤 그 규칙을 따른다.

## 작업
0-1. docs/UPGRADE_PLAN_v2.md §2 블록 → 루트 CLAUDE.md 저장.
     같은 내용을 .cursor/rules/drumbeat.mdc 로 복제 (front matter: description, alwaysApply: true).

0-2. <script> 맨 위에 "섹션 목차" 주석 추가.
     각 섹션 헤더 문자열만 나열한다 (라인 번호는 적지 않는다 — 금방 틀어진다).

0-3. CONFIG 위에 const APP_VERSION = "2.0.0-p0"; 추가.
     설정 모달 맨 아래에 작은 회색 글씨 "버전 2.0.0-p0" 표시.
     이후 Phase마다 접미사를 -p1, -p2 … 로 올린다.

0-4. 디버그 노출: URL에 debug=1 또는 selftest=1이 있을 때만
     window.App = App;
     window.__DRUM = { CONFIG, KIT, PHOTO_KIT, GROOVES, PIECE_IDS };

0-5. KIT 서명
     function kitSignature(){
       return PIECE_IDS.map(id => { const k = KIT[id];
         return [id, k.keyLabel, k.codes.join("+"), k.x, k.y, k.r, k.color, k.z].join(":"); }).join("|");
     }
     현재 값으로 계산한 문자열을 const KIT_SIGNATURE = "…" 로 박아 둔다.
     boot() 시작 직후 1회 비교해 다르면 console.error("[KIT] 절대 변경 금지 값이 바뀌었습니다").
     (CalibrationTool이 debug 모드에서 KIT를 직접 움직이므로 부팅 시점에만 검사한다)

0-6. SelfTest 하네스 — 새 섹션 "SelfTest — ?selftest=1"
     const SelfTest = {
       cases: [],
       add(id, title, fn, opts = {}){ this.cases.push({ id, title, fn, known: !!opts.known }); },
       async run(){
         const rows = [];
         for(const c of this.cases){
           const t0 = performance.now();
           let ok = false, note = "";
           try{ const r = await c.fn(); ok = r !== false; note = typeof r === "string" ? r : ""; }
           catch(e){ note = String(e && e.message || e); }
           rows.push({ id: c.id, title: c.title, known: c.known, ok, note, ms: Math.round(performance.now() - t0) });
         }
         const gate = rows.filter(r => !r.known);
         const summary = { pass: gate.filter(r => r.ok).length, total: gate.length,
                           knownOpen: rows.filter(r => r.known && !r.ok).length, rows };
         console.table(rows);
         this._render(summary);
         window.__SELFTEST__ = summary;
         return summary;
       },
       _render(s){ /* 오른쪽 위 고정 패널. 제목 "SELFTEST 12/12 PASS · 알려진 문제 4".
                      실패 행 빨강, known 실패 노랑, note 표시, 닫기 버튼. 모든 텍스트는 textContent */ }
     };
     const assert = (cond, msg) => { if(!cond) throw new Error(msg); };
     boot()에서 홈 전환이 끝난 뒤 selftest=1이면 SelfTest.run().
     규칙: 케이스는 오디오를 재생하지 않는 순수 계산만 한다. (자동재생 정책 때문에 오디오 시계가 멈춰 있을 수 있음)

0-7. 기본 케이스
     T0.1 모든 GROOVES가 _normalize()를 통과 (null 없음), 난이도별 동시 타격 제한 초과 0
     T0.2 kitSignature() === KIT_SIGNATURE
     T0.3 CODE_TO_PIECE에 코드 20개(Digit1~0, Numpad1~0), 악기당 정확히 2개
     T0.4 전 그루브 buildNotes(g).length === g.notesTotal
     T0.5 전 그루브 buildLoopEvents(g).loopDur × 1000 과 steps × stepMs(g) 차이 < 0.5ms
     T0.6 벡터 모드, 가상 rect {x:0,y:0,w:1280,h:800}에서 hitTest(각 악기 중심) === 그 악기

     알려진 문제 케이스 (known:true — 실패해도 게이트에서 제외, 해당 Phase에서 known 해제)
     K1.1 [F03] sixteen-groove 하이햇 간격(178.6ms)의 정중앙 오차 89.3ms가 현재 CONFIG.windows로 miss인가 → 현재 great이므로 FAIL
     K2.1 [F09] 루프 길이 2,000ms에 t=2,300ms 이벤트가 있을 때 루프 경계를 넘는 이벤트가 0개인가 → 현재 정규화가 없으므로 FAIL
     K3.1 [F14] 사진 모드 PHOTO_KIT에서 킥 중심 탭이 kick을 반환하는가 → 현재 splash라 FAIL
     K3.2 [F17] 390×844 세로 레이아웃 공식으로 계산한 라이드 원이 화면 안에 들어오는가 → 현재 392px라 FAIL

0-8. README에 "개발·검증" 절 추가: 로컬 서버 실행 → index.html?selftest=1 확인 → index.html?debug=1 보정 도구 사용법.

## 금지
- APP_VERSION 표시와 selftest 패널 외에 UI·동작·수치를 바꾸지 않는다.

## 수용 기준
- [ ] index.html?selftest=1 → T0.1~T0.6 PASS, K 케이스 4개가 노란색으로 표시
- [ ] 일반 모드에서 selftest 패널·window.App 노출 없음
- [ ] 1440×900 홈·자유 연주 화면이 변경 전과 같음 (버전 표기 제외)
- [ ] CLAUDE.md, .cursor/rules/drumbeat.mdc 존재
멈추고 보고한다.
````

⚠️ **흔한 실패**
- selftest 안에서 `App.audio.init()`을 호출하면 자동재생 정책 때문에 오디오 시계가 멈춰 테스트가 무한 대기한다. 케이스는 순수 계산만 한다.
- `KIT_SIGNATURE`를 에이전트가 "현재 값으로 갱신"해 버리면 감시가 무력화된다. 서명 상수는 Phase 0에서 한 번만 만들고, 이후 수정은 보고서에 사유를 적어 사람의 승인을 받는다.

---

### Phase 1 — 타이밍·판정 정확도

**목표**: "메트로놈에 맞춰 정확히 치면 PERFECT, 리듬을 틀리면 MISS"가 모든 모드·속도·기기에서 성립하게 만든다.
**해결**: F01 F02 F03 F04 F05 F06 F07 F08 F12

````markdown
# [Phase 1] 타이밍·판정 정확도 (F01–F08, F12)

## 컨텍스트
CLAUDE.md 규칙을 따른다. 실측으로 확인된 문제:
- 따라하기 메트로놈이 노트 그리드보다 120ms 빠르고, 카운트인 동안 이중 클릭 (F01)
- 게임 첫 노트를 일찍 치면 입력이 버려져 MISS (F02)
- 고정 판정창 때문에 16분음표 정중앙 타격이 GREAT/PERFECT (F03)
- 오타 무처벌: 10키 연타 봇이 MISS 0 · 콤보 96/96 (F04)
- 입력 시각·출력 지연 미반영, 보정 ±100ms (F05)
- 게임 무음, 재진입 카운트 없음, 탭 전환 미처리 (F06–F08)
- 정지해도 예약된 클릭이 취소되지 않음 (F12)

## 1-1. Clock — "귀에 들리는 시각" 시계 (F05)
AudioEngine 섹션 뒤에 새 섹션 추가.

const Clock = {
  /* 스피커에서 지금 들리는 오디오 시각(초). 판정·어프로치 링·플레이헤드·카운트다운 표시 전용 */
  heardNow(){
    const ctx = App.audio && App.audio.ctx;
    if(!ctx) return 0;
    const lat = ctx.outputLatency || ctx.baseLatency || 0;
    if(ctx.state === "running" && typeof ctx.getOutputTimestamp === "function"){
      const ts = ctx.getOutputTimestamp();
      if(ts && ts.performanceTime > 0 && Number.isFinite(ts.contextTime)){
        const v = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
        if(Math.abs(v - (ctx.currentTime - lat)) < 0.25) return v;      // 비정상 값 방어
      }
    }
    return ctx.currentTime - lat;       // 일시정지 중에는 반드시 이 경로 (시간이 흐르는 것처럼 계산되는 버그 방지)
  },
  /* 입력 이벤트 timeStamp(performance 기준 ms) → 들리는 오디오 시각(초) */
  eventToHeard(evtTs){
    const nowP = performance.now();
    const ageMs = (Number.isFinite(evtTs) && evtTs > 0 && evtTs <= nowP + 5) ? Math.min(250, nowP - evtTs) : 0;
    return this.heardNow() - Math.max(0, ageMs) / 1000;
  }
};

규칙 (코드 주석으로도 남긴다)
- 소리 예약(when)은 계속 ctx.currentTime 기준.
- NoteManager 게임 시간, 카운트다운, 시퀀서 플레이헤드, 미리듣기 진행선은 Clock.heardNow() 기준으로 바꾼다.
- hitPiece(pieceId, source = "key", gain = CONFIG.gains.normal, opts = {}) 로 시그니처를 확장한다.
  opts.heardTime(초)이 없으면 Clock.eventToHeard(opts.evtTs)로 계산한다.
  키보드·캔버스 포인터·패드 핸들러는 e.timeStamp를 opts.evtTs로 넘긴다.
  기존 형태 hitPiece(pid, "key") 호출은 그대로 동작해야 한다.

## 1-2. JudgeEngine — 순수 판정 엔진 (F02, F03, F04)
새 섹션 "JudgeEngine — 순수 판정 (DOM·오디오 비의존)". NoteManager는 이 엔진을 감싸 화면 효과만 담당한다.

CONFIG에 추가:
  windowCaps: { goodRatio: 0.45, greatRatio: 0.30, perfectRatio: 0.20, perfectFloorMs: 35 },
  strictCombo: { game: true, practice: false },       // 다른 악기 오타 시 콤보 끊기
  precisionCap: { threshold: 0.80, maxGrade: "B" },   // 정밀도 80% 미만이면 등급 상한 B
  resumeCountBeats: 2,
  lateSkipSec: 0.03,

function computeWindows(ioiMs, mult = 1){
  const B = CONFIG.windows, C = CONFIG.windowCaps;
  const ioi = ioiMs > 0 ? ioiMs : Infinity;
  const good    = Math.min(B.good * mult,    C.goodRatio * ioi);
  const great   = Math.min(B.great * mult,   C.greatRatio * ioi, good);
  const perfect = Math.min(B.perfect * mult, Math.max(C.perfectFloorMs, C.perfectRatio * ioi), great);
  return { perfect, great, good };
}
// 핵심: 연습 배율(mult)을 곱한 "뒤에" 음 간격 상한(0.45×간격)을 적용한다.
// 그래서 어떤 배율에서도 good 창이 간격의 절반을 넘지 않고, 정중앙 타격은 항상 MISS다.

const GRADE_ORDER = ["D", "C", "B", "A", "S"];
const minGrade = (a, b) => GRADE_ORDER[Math.min(GRADE_ORDER.indexOf(a), GRADE_ORDER.indexOf(b))];
const gradeFromAcc = acc => { for(const [min, g] of CONFIG.grades) if(acc >= min) return g; return "D"; };

class JudgeEngine {
  /* notes: 시간순 [{pieceId, timeMs, accent, ghost, open, step, loop}] */
  constructor(notes, { mult = 1, activeFromMs = -Infinity, strict = true } = {}){
    this.notes = notes; this.activeFromMs = activeFromMs; this.strict = strict;
    this.stats = { perfect: 0, great: 0, good: 0, miss: 0, wrong: 0, extra: 0 };
    this.combo = 0; this.maxCombo = 0; this.score = 0; this.perPiece = {};
    this.assignWindows(mult);
  }
  assignWindows(mult){
    const byPiece = {};
    for(const n of this.notes) (byPiece[n.pieceId] ||= []).push(n);
    for(const list of Object.values(byPiece)){
      for(let i = 0; i < list.length; i++){
        const prev = i > 0 ? list[i].timeMs - list[i - 1].timeMs : Infinity;
        const next = i < list.length - 1 ? list[i + 1].timeMs - list[i].timeMs : Infinity;
        list[i].win = computeWindows(Math.min(prev, next), mult);
      }
    }
    this.maxGood = this.notes.reduce((m, n) => Math.max(m, n.win.good), 0);
  }
  /* 입력 1회. tMs = 게임 시간(ms, 보정값 적용 후). 반환 kind: note | wrong | extra | inactive */
  hit(pieceId, tMs, { open = false } = {}){
    if(tMs < this.activeFromMs) return { kind: "inactive" };
    let best = null, bestAbs = Infinity;
    for(const n of this.notes){
      if(n.timeMs - tMs > this.maxGood) break;
      if(n.judged || n.pieceId !== pieceId) continue;
      const d = Math.abs(tMs - n.timeMs);
      if(d <= n.win.good && d < bestAbs){ best = n; bestAbs = d; }
    }
    if(best){
      const j = bestAbs <= best.win.perfect ? "perfect" : bestAbs <= best.win.great ? "great" : "good";
      best.judged = true; best.judgment = j; best.deltaMs = tMs - best.timeMs;
      this._apply(j, pieceId);
      return { kind: "note", note: best, judgment: j, deltaMs: best.deltaMs };
    }
    // 같은 악기 노트가 가까이 있으면 extra(겹쳐 친 것), 없으면 wrong(엉뚱한 악기·엉뚱한 리듬)
    const samePieceNear = this.notes.some(n => n.pieceId === pieceId && Math.abs(tMs - n.timeMs) <= Math.max(2 * n.win.good, 120));
    const kind = samePieceNear ? "extra" : "wrong";
    this.stats[kind]++;
    if(kind === "wrong" && this.strict) this.combo = 0;
    return { kind };
  }
  /* 시간 경과: 창이 지난 노트를 miss 처리하고 목록 반환 */
  expire(tMs){
    const out = [];
    for(const n of this.notes){
      if(n.timeMs - tMs > this.maxGood) break;
      if(!n.judged && tMs - n.timeMs > n.win.good){
        n.judged = true; n.judgment = "miss"; this._apply("miss", n.pieceId); out.push(n);
      }
    }
    return out;
  }
  _apply(j, pieceId){
    this.stats[j]++;
    const p = (this.perPiece[pieceId] ||= { total: 0, hit: 0 });
    p.total++;
    if(j === "miss"){ this.combo = 0; return; }
    p.hit++; this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += Math.round(CONFIG.scores[j] * (1 + Math.min(this.combo, 50) * 0.01));
  }
  accuracy(){
    const s = this.stats, judged = s.perfect + s.great + s.good + s.miss;
    return judged ? Math.round((s.perfect + s.great * 0.7 + s.good * 0.4) / judged * 1000) / 10 : 100;
  }
  precision(){
    const s = this.stats, hits = s.perfect + s.great + s.good, all = hits + s.wrong + s.extra;
    return all ? hits / all : 1;
  }
  grade(){
    let g = gradeFromAcc(this.accuracy());
    if(this.precision() < CONFIG.precisionCap.threshold) g = minGrade(g, CONFIG.precisionCap.maxGrade);
    return g;
  }
}

NoteManager 변경
- start(groove, t0Audio, { practice, speed }) 에서
  this.engine = new JudgeEngine(notes, {
    mult: practice ? CONFIG.practiceWindowMult : 1,
    activeFromMs: practice ? -Infinity : -(notes[0] ? notes[0].win.good : 0),   // 첫 노트 조기 타격 허용 (F02)
    strict: practice ? CONFIG.strictCombo.practice : CONFIG.strictCombo.game });
  주의: activeFromMs는 assignWindows 뒤에 계산되어야 하므로, 엔진 생성 후 engine.activeFromMs를 다시 설정해도 된다.
- nowMs() = (Clock.heardNow() - this.t0) * 1000
- judgeHit(pieceId, heardSec, opts) → tMs = (heardSec - t0) * 1000 + settings.inputOffsetMs → engine.hit()
  kind === "note" → 팝업·파티클·onJudge / "wrong" → 해당 악기 위 작은 회색 "오타" 팝업(엄격 모드면 콤보 초기화) / "extra" → 표시 없음(집계만)
- update() → engine.expire(nowMs()) 결과로 MISS 팝업
- judgeActive 불리언은 제거하고 activeFromMs로 대체한다.
- ScoringSystem은 엔진 값을 그대로 노출하는 얇은 어댑터로 바꾸고, result()에 precision·wrong·extra를 추가한다.

hitPiece 라우팅 (F02 핵심)
  else if(st === "gamePlaying" || st === "gameCountdown") App.notes.judgeHit(pieceId, heard, opts);

HUD·결과
- HUD 정확도 옆에 "오타 n" 작은 칩.
- 결과 화면에 "정밀도 NN%" 추가, wrong·extra 칩 추가.
- 정밀도 80% 미만이면 피드백 첫 줄: "칠 곳만 정확히 쳐 보세요 — 오타 n회".

## 1-3. 카운트인 단일화 — 메트로놈이 카운트인까지 담당 (F01, F12)
순수 계획 함수:
function planCountIn(nowSec, bpm, beats = 4, leadSec = 0.2){
  const spb = 60 / bpm, countStart = nowSec + leadSec;
  return { spb, beats, countStart, gridStart: countStart + beats * spb };
}

Metronome 변경
- start({ at = null, beat = 0 } = {}): _nextTime = at ?? now + 0.08, _beat = beat.
  anchor = { time: _nextTime, beat } 저장 (Phase 2 다운비트 계산에 사용).
- stopAt(tSec): tSec 이후 박은 예약하지 않고, 지나면 타이머 정리.
- 세션 버스 (F12): start()마다 this.bus = ctx.createGain(); this.bus.connect(App.audio.metronomeGain);
  click()은 이 bus로 연결한다. stop()에서
    this.bus.gain.setValueAtTime(0, ctx.currentTime);
    const b = this.bus; setTimeout(() => b.disconnect(), 300);
  → 이미 예약된 클릭도 무음이 된다. DrumSynth.click(t0, accent, dest)에 목적지 인자를 추가한다.
- LoopScheduler도 같은 방식으로 run마다 세션 버스를 만들고, AudioEngine.play(pieceId, { gain, when, bus })가 bus를 받게 한다.

GuideMode.follow() 교체
  const g = this.groove, bpm = g.bpm * this.speed;
  const p = planCountIn(App.audio.now(), bpm, 4, 0.2);
  App.metronome.stop();
  App.metronome.bpm = bpm;
  App.metronome.start({ at: p.countStart, beat: 0 });        // 수동 카운트 클릭 4개 삭제 → 이중 클릭 제거
  App.notes.start(g, p.gridStart, { practice: true, speed: this.speed });
  App.countdown.begin(p);                                      // _cdSmall(setTimeout) 삭제

Countdown 모듈 (updateCountdown 일반화)
const Countdown = {
  cd: null,
  begin({ countStart, spb, beats, words = null, onGo = null }){
    this.cd = { countStart, spb, beats, words: words || ["원", "투", "쓰리", "포!"].slice(4 - beats), lastIdx: -1, fired: false, onGo };
    $("#countdown").hidden = false; $("#cd-num").textContent = "";
  },
  update(){                          // rAF에서 매 프레임
    const cd = this.cd; if(!cd) return;
    const now = Clock.heardNow(), idx = Math.floor((now - cd.countStart) / cd.spb);
    if(idx >= 0 && idx < cd.beats && idx !== cd.lastIdx){ cd.lastIdx = idx; /* 단어 팝 애니메이션 */ }
    if(!cd.fired && now >= cd.countStart + cd.beats * cd.spb){
      cd.fired = true; /* GO 연출(게임일 때만) */ const f = cd.onGo; this.cd = null;
      setTimeout(() => { $("#countdown").hidden = true; }, 700);     // 연출 종료만 setTimeout 허용
      if(f) f();
    }
  },
  cancel(){ this.cd = null; $("#countdown").hidden = true; }
};

## 1-4. 게임 시작·반주 (F02, F06)
설정 추가: settings.gameAccomp = "click" (기본) | "none" | "guide", settings.volumes.guide = 0.35
설정 모달: "게임 반주: 카운트인만 / 메트로놈 / 메트로놈+가이드 연주", "가이드 볼륨" 슬라이더.

async function startGame(groove){
  await App.bootAudio();
  App.audio.stopAll(0.15);
  const p = planCountIn(App.audio.now(), groove.bpm, 4, 0.35);
  const acc = App.progress.settings.gameAccomp;
  App.metronome.stop(); App.metronome.bpm = groove.bpm;
  App.metronome.start({ at: p.countStart, beat: 0 });
  if(acc === "none") App.metronome.stopAt(p.gridStart + 0.01);      // 카운트인 + GO 클릭까지만
  App.notes.start(groove, p.gridStart, { practice: false });
  if(acc === "guide") App.guidePlayer.start(groove, p.gridStart, App.progress.settings.volumes.guide);
  App.countdown.begin({ ...p, onGo: () => App.state.set(APP_STATES.GAME_PLAYING) });
}
- guidePlayer: LoopScheduler 인스턴스. loops = groove.loops, 세션 버스 게인 = 가이드 볼륨.
  비주얼은 타격 애니메이션 없이 링 아래 옅은 점멸만 (플레이어 타격과 구분).
- 게임 종료·일시정지·그만하기에서 metronome.stop(), guidePlayer.stop() 호출.

## 1-5. 입력 보정 & 자동 보정 마법사 (F05)
- settings.offsetMs → settings.inputOffsetMs 로 이름 변경 (Phase 2 마이그레이션 전까지 읽을 때 inputOffsetMs ?? offsetMs ?? 0).
- 슬라이더 −300 ~ +300, step 5. 라벨: "판정 타이밍 보정 (−: 입력을 앞당겨 판정 · +: 늦춰 판정)"
- 설정 모달에 [자동 보정] 버튼 → 보정 모달

function estimateOffset(errorsMs, { minValid = 10, madLimit = 60 } = {}){
  const valid = errorsMs.filter(Number.isFinite);
  const med = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  if(valid.length < minValid) return { ok: false, reason: "탭 횟수가 부족해요", used: valid.length };
  const m1 = med(valid), kept = valid.filter(e => Math.abs(e - m1) <= madLimit);
  if(kept.length < minValid) return { ok: false, reason: "탭 간격이 너무 들쭉날쭉해요", used: kept.length };
  const m2 = med(kept);
  return { ok: true, meanErrorMs: Math.round(m2), used: kept.length, rejected: valid.length - kept.length,
           offsetMs: Math.max(-300, Math.min(300, -Math.round(m2 / 5) * 5)) };
}

보정 흐름
1) ♩=90, 카운트인 4 + 측정 클릭 16개를 메트로놈으로 재생 (planCountIn 사용)
2) 이 모달이 열려 있는 동안 키 입력·터치는 hitPiece로 보내지 않는다 (드럼 소리 없이 원형 펄스만)
3) 탭마다 err = (Clock.eventToHeard(e.timeStamp) − 가장 가까운 측정 클릭 시각) × 1000, |err| < spb/2 일 때만 수집
4) 마지막 클릭 + 1박 뒤 estimateOffset → "평균 42ms 늦게 치고 있어요 → 보정값 −40ms" [적용] [다시 측정]
5) 블루투스 이어폰 사용 시 보정을 권장하는 안내 문구를 설정 모달에 한 줄 추가

## 1-6. 일시정지 재진입 카운트 (F07)
function planResume({ nowSec, t0, spb, beats, lead = 0.1 }){
  const pausedGame = nowSec - t0;                               // 초
  const reentry = Math.ceil(pausedGame / spb - 1e-6) * spb;     // 다음 박(게임 시간)
  const newT0 = nowSec + lead + beats * spb - reentry;
  return { t0: newT0, countStart: newT0 + reentry - beats * spb, reentry };
}
resumeGame():
  ctx.resume() 완료 후
  const p = planResume({ nowSec: App.audio.now(), t0: App.notes.t0, spb: 60 / groove.bpm, beats: CONFIG.resumeCountBeats });
  App.notes.t0 = p.t0;                                           // 게임 시간이 박 경계로 되감김
  App.metronome.stop(); 반주 설정이 click/guide면 metronome.start({ at: p.countStart, beat: Math.round((p.countStart - p.t0) * groove.bpm / 60) });
  guide면 guidePlayer를 at = p.t0 로 재시작 (지난 이벤트는 1-7 규칙으로 건너뜀)
  Countdown.begin({ countStart: p.countStart, spb, beats: 2, words: ["둘", "하나"], onGo: () => App.state.set(GAME_PLAYING) })
  재진입 카운트 동안에도 판정은 켜 둔다.
일시정지 진입 시 metronome.stop(), guidePlayer.stop() (세션 버스로 예약 클릭까지 무음).

## 1-7. 탭 전환 자동 정지 & 지난 이벤트 건너뛰기 (F08)
document.addEventListener("visibilitychange", onHidden); window.addEventListener("pagehide", onHidden);
function onHidden(){
  if(!document.hidden && event.type !== "pagehide") return;
  const st = App.state.current;
  if(st === "gamePlaying") App.state.set(APP_STATES.PAUSED);
  else if(st === "gameCountdown"){ App.countdown.cancel(); App.state.set(APP_STATES.GROOVE_SELECT, { purpose: "game" }); }
  else if(st === "grooveGuide" && App.guide.mode !== "idle"){ App.guide.stopAll(); App.ui.toastOnReturn("탭을 벗어나 연습을 멈췄어요"); }
  else if(st === "freeplay" && (App.metronome.isOn || App.recorder.playing || App.recorder.recording)){
    if(App.recorder.recording) App.recorder.stopRecord();
    App.recorder.stopLoop(); App.metronome.stop(); App.ui.syncMetroButton();
    App.ui.toastOnReturn("백그라운드에서 재생을 멈췄어요");
  }
}
toastOnReturn(msg): 다음 visibilitychange(visible) 때 toast 표시.

스케줄러 캐치업 규칙 (Metronome·LoopScheduler 공통)
- LoopScheduler._tick: 이벤트 시각 t < now − CONFIG.lateSkipSec 이면 재생·비주얼 없이 인덱스만 넘긴다.
- Metronome._tick 앞부분:
  function skipLateBeats(nextTime, beat, now, spb, late){
    if(nextTime >= now - late) return { nextTime, beat };
    const skip = Math.ceil((now - late - nextTime) / spb);
    return { nextTime: nextTime + skip * spb, beat: beat + skip };
  }

## 1-8. 디버그 타이밍 오버레이
?debug=1 에서 HUD 아래에 최근 20타의 deltaMs(음수=빠름) 목록과 평균·표준편차, 현재 inputOffsetMs,
ctx.outputLatency·baseLatency 값을 표시한다. (사람이 귀·손으로 검증할 때 사용)

## 1-9. selftest 추가
T1.1 computeWindows: IOI 20~2000ms(10ms 간격) × mult {1, 1.6}에서 perfect ≤ great ≤ good, good ≤ 0.45×IOI
T1.2 전 그루브 × 속도 {0.7, 0.85, 1} × mult {1, 1.6}: 같은 악기 최소 간격의 정중앙 → miss, 0ms → perfect   (K1.1 known 해제)
T1.3 JudgeEngine 봇 (money-beat, sixteen-groove 각각)
     (a) 완벽 봇: 모든 노트를 0ms에 입력 → accuracy 100, grade "S", wrong+extra 0
     (b) +40ms 봇 → miss 0
     (c) 연타 봇: 0ms부터 끝까지 100ms마다 10개 악기 전부 입력 (strict) → precision < 0.10, maxCombo < 10, grade는 B 이하
     (d) 첫 노트를 −40ms에 입력, activeFromMs = −첫 노트 good → 첫 노트 judgment가 miss가 아님
T1.4 planCountIn(10, 70, 4, 0.2): gridStart − countStart = 4×(60/70) (오차 1e-9). follow·startGame이 이 함수만 사용하는지 코드 검색 결과를 보고서에 첨부
T1.5 estimateOffset([37,39,40,41,42,42,43,44,45,46,40,44,180,175]) → ok, offsetMs = −40, rejected = 2
T1.6 Clock.eventToHeard: App.audio.ctx를 가짜 객체 {state:"suspended", currentTime:10, outputLatency:0.02}로 잠시 바꾸고
     evtTs = performance.now() − 16 → 결과 9.964 ±0.002 (테스트 후 원복)
T1.7 planResume({ nowSec: 12.34, t0: 10, spb: 0.5, beats: 2 }) → countStart = 12.44, t0 = 10.94, (countStart − t0)/spb = 3(정수), reentry = 2.5
T1.8 skipLateBeats(nextTime 5.0, beat 0, now 7.26, spb 0.5, late 0.03) → nextTime ≥ 7.23 이고 (nextTime − 5.0)/0.5 정수

## 금지
- KIT·키 매핑·그루브 데이터 수정 금지. 판정 등급 기준(CONFIG.grades)·점수표 변경 금지.
- setTimeout으로 박·카운트 타이밍을 맞추지 않는다.

## 수용 기준
- [ ] T1.1~T1.8 PASS, K1.1 known 해제
- [ ] 따라하기 ♩=70: 카운트인 클릭이 박마다 한 번씩만 들린다 👀
- [ ] debug 로그에서 메트로놈 클릭 예약 시각과 그리드(gridStart + k·spb) 차이 |Δ| < 2ms
- [ ] 게임 첫 노트 −40ms 타격이 판정된다
- [ ] 16비트 그루브에서 16분음표 정중앙만 연타하면 MISS가 난다 👀
- [ ] 결과 화면에 정밀도·오타 표시, 연타 시 등급 B 이하
- [ ] 게임 반주 3종 동작, 기본값 "메트로놈"
- [ ] 게임 중 탭 전환 → 일시정지 모달, 이어하기 → 2박 카운트 후 재개, MISS 폭주 없음 👀
- [ ] 자동 보정 마법사로 inputOffsetMs 설정, 범위 ±300ms
멈추고 보고한다.
````

🧪 **사람이 하는 확인 절차** (5분)
1. `?debug=1`로 열고 그루브 배우기 → `first-beat` → 따라하기. 카운트인이 "딱·딱·딱·딱"으로 한 번씩만 들리는지 듣는다.
2. 메트로놈에 맞춰 킥·스네어를 20번 친다. 디버그 오버레이 평균 delta가 0±25ms 안인지 본다. 크게 치우치면 자동 보정을 실행한 뒤 다시 확인한다.
3. 리듬 게임 `sixteen-groove`에서 하이햇을 일부러 16분음표 사이(e와 & 사이)에만 친다. MISS가 나야 한다.
4. 게임 도중 다른 탭으로 갔다가 돌아온다. 일시정지 → 이어하기 → "둘·하나" 후 재개되는지 확인한다.

⚠️ **흔한 실패**
- `currentTime`과 `heardNow()`를 섞으면 링과 판정이 출력 지연만큼 어긋난다. 예약에는 currentTime, 표시·판정에는 heardNow만 쓴다.
- `computeWindows` 밖에서 연습 배율을 다시 곱하면 정중앙 문제가 재발한다. 배율은 이 함수 한 곳에서만 적용한다.
- JudgeEngine 안에서 `App`이나 DOM을 참조하면 selftest가 불가능해진다. 화면 효과는 NoteManager가 결과 객체를 받아 처리한다.
- `activeFromMs`를 첫 노트 창 계산 전에 넣으면 0이 들어가 F02가 재발한다.

---

### Phase 2 — 녹음·패턴·저장 견고성

**목표**: 녹음한 루프가 메트로놈과 끝까지 맞고, 저장한 패턴과 기록이 사라지지 않게 한다.
**해결**: F09 F10 F11 F13

````markdown
# [Phase 2] 녹음·패턴·저장 견고성 (F09–F11, F13)

## 컨텍스트
CLAUDE.md 규칙을 따른다. Phase 1의 Clock·세션 버스·캐치업 규칙이 이미 있다.
실측: 1마디(2,000ms) 루프에 2,300ms 이벤트가 섞이면 2·3번째 루프 첫 킥이 210·181ms 늦게 재생된다 (F09).

## 2-1. 루프 이벤트 정규화 (F09)
function normalizeLoopEvents(events, durMs, { snapMs = 40, dedupeMs = 25 } = {}){
  if(!(durMs > 0)) return [];
  const out = events.map(e => {
    let t = ((e.t % durMs) + durMs) % durMs;        // 루프 밖 이벤트는 루프 안으로 접는다
    if(durMs - t < snapMs) t = 0;                    // 루프 끝 직전 = 다음 루프 첫 박
    return { ...e, t };
  }).sort((a, b) => a.t - b.t);
  const last = {};
  return out.filter(e => {
    const prev = last[e.pieceId];
    if(prev != null && e.t - prev < dedupeMs) return false;
    last[e.pieceId] = e.t; return true;
  });
}
- Recorder는 재생·저장 직전에 항상 정규화한다.
- LoopScheduler.start()도 방어적으로 timeSec을 loopDur로 접고 정렬한다 (다른 호출자 보호).

## 2-2. 다운비트 정렬 녹음 (F10)
Metronome에 추가 (Phase 1의 anchor 사용):
nextDownbeatAfter(tSec){
  const spb = 60 / this.bpm, bpb = this.beatsPerBar;
  const k = Math.ceil((tSec - this.anchor.time) / spb - 1e-6);
  const beat = this.anchor.beat + k, toBar = (bpb - (beat % bpb)) % bpb;
  return this.anchor.time + (k + toBar) * spb;
}
setBpm(v){ this.anchor = { time: this._nextTime, beat: this._beat }; this.bpm = v; }   // BPM 슬라이더는 반드시 setBpm 사용

녹음 흐름
- 메트로놈 ON: [● 녹음] → "다음 마디부터 녹음" 대기 상태 (버튼 점멸 + 남은 박 숫자)
  startT = metronome.nextDownbeatAfter(App.audio.now() + 0.05), gridLocked = true, bpm·meter 기록
  대기 중 타격은 음수 t로 기록 → 정규화에서 끝 스냅으로 첫 박에 붙는다
- 메트로놈 OFF: 기존처럼 즉시 시작, gridLocked = false
- 타격 시각은 hitPiece opts의 heard 시각: t = (heard − startT) × 1000

길이 결정 (순수 함수)
function lockedLoopLength(rawMs, barMs, graceMs){
  return Math.max(barMs, Math.ceil((rawMs - graceMs) / barMs) * barMs);
}
- graceMs = 반 박 (30000 / bpm). 마디선 직후 반 박 안에 정지하면 그 마디는 넣지 않는다.
- Math.round로 내림 반올림하지 않는다 — F09의 원인.
- stopRecord(): gridLocked면 durMs = lockedLoopLength(raw, barMs, graceMs), 아니면 raw → events = normalizeLoopEvents(events, durMs)

## 2-3. 박자 맞춤(퀀타이즈) — 비파괴, gridLocked일 때만
function quantizeEvents(events, { bpm, stepsPerBeat, strength = 1 }){
  const grid = 60000 / bpm / stepsPerBeat;
  return events.map(e => { const q = Math.round(e.t / grid) * grid; return { ...e, t: e.t + (q - e.t) * strength }; });
}
- 원본 events는 그대로 두고 quantize 설정 { stepsPerBeat, strength }만 저장한다.
- 재생 = normalizeLoopEvents(quantizeEvents(raw, q), durMs)
- UI: 툴바 더보기 → "박자 맞춤: 끄기 / 8분 / 16분 / 셋잇단 8분" + "강도: 50% / 100%"
  gridLocked가 아니면 비활성 + 안내 "메트로놈을 켜고 녹음하면 쓸 수 있어요"

## 2-4. 선택 과제: 겹쳐 녹음(오버더브)
루프 재생 중 [● 녹음] → 현재 루프 위치 기준으로 이벤트 추가, 정지 시 합쳐서 정규화. 되돌리기 1단계.

## 2-5. 패턴 보관함 (F11)
스키마 v2
{ id: "pat_" + Date.now().toString(36), name, events: [{ t, pieceId, gain, open? }], durMs,
  bpm: number | null, meter: "4/4", gridLocked: boolean, quantize: null | { stepsPerBeat, strength },
  createdAt, updatedAt }
- 최대 50개. 가득 차면 저장하지 않고 모달 "보관함이 가득 찼어요. 지울 패턴을 골라 주세요" (말없이 삭제 금지)
- 이름 규칙
  function nextPatternName(list){
    const nums = list.map(p => /^패턴 (\d+)$/.exec(p.name)).filter(Boolean).map(m => +m[1]);
    return `패턴 ${nums.length ? Math.max(...nums) + 1 : 1}`;
  }
- <select id="sel-patterns"> 대신 [패턴 보관함] 모달: 행마다 이름(input maxlength 30), 길이, 타 수, ♩,
  [불러오기] [삭제] [파일로 내보내기]. 하단 [파일에서 가져오기]
- 삭제 후 5초 동안 토스트 "삭제했어요 · 되돌리기"
- 내보내기: { "app": "drumbeat", "type": "pattern", "v": 2, "pattern": { … } } → 드럼비트_패턴_<이름>.json (Blob + a[download])
- 가져오기 검증 (실패 시 이유를 한 문장으로 반환)
  파일 ≤ 200KB · app/type/v 일치 · events ≤ 2,000개 · pieceId ∈ PIECE_IDS · t·gain·durMs가 유한수
  · 0 < durMs ≤ 120,000 · gain 0~1.2 · name은 제어문자 제거 후 30자 절삭 → 통과하면 새 id 부여

## 2-6. Storage v2 & 마이그레이션 (F13)
const STORE_V1 = { settings: "drumbeat.v1.settings", records: "drumbeat.v1.records", patterns: "drumbeat.v1.patterns" };
const STORE = { meta: "drumbeat.v2.meta", settings: "drumbeat.v2.settings", records: "drumbeat.v2.records",
  patterns: "drumbeat.v2.patterns", userGrooves: "drumbeat.v2.userGrooves", sessions: "drumbeat.v2.sessions", midi: "drumbeat.v2.midi" };

class Storage {
  constructor(backend){ this.b = backend; }
  get(key, fb){ try{ const v = this.b.getItem(key); return v ? JSON.parse(v) : fb; }catch(e){ return fb; } }
  set(key, obj){
    try{ this.b.setItem(key, JSON.stringify(obj)); return true; }
    catch(e){ if(e && (e.name === "QuotaExceededError" || e.code === 22)) toast("저장 공간이 가득 찼어요. 오래된 패턴이나 기록을 정리해 주세요"); return false; }
  }
}
class MemoryBackend {
  constructor(){ this.m = new Map(); }
  getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v){ this.m.set(k, String(v)); }
  removeItem(k){ this.m.delete(k); }
}
function migrateV1toV2(st){
  if(st.get(STORE.meta, null)) return false;
  const s1 = st.get(STORE_V1.settings, {}), r1 = st.get(STORE_V1.records, {}), p1 = st.get(STORE_V1.patterns, []);
  const { offsetMs, ...rest } = s1;
  st.set(STORE.settings, { ...rest, inputOffsetMs: offsetMs || 0 });
  st.set(STORE.records, r1);
  st.set(STORE.patterns, p1.map((p, i) => ({ id: "pat_" + (p.ts || Date.now()).toString(36) + "_" + i, name: p.name,
    events: p.events, durMs: p.durMs, bpm: null, meter: "4/4", gridLocked: false, quantize: null,
    createdAt: p.ts || Date.now(), updatedAt: p.ts || Date.now() })));
  st.set(STORE.meta, { schema: 2, from: 1, migratedAt: Date.now() });
  return true;
}
- v1 키는 지우지 않는다 (롤백 대비). 설정 모달에 "이전 버전 데이터 보관 중" + [이전 데이터 삭제]
- localStorage 접근이 막힌 환경(일부 시크릿 모드)은 MemoryBackend로 폴백 + 토스트 "이 브라우저에서는 기록이 저장되지 않아요"

## 2-7. 오디오 복구 배너 (F13)
AudioEngine.init()에서
ctx.onstatechange = () => {
  const userPaused = App.state.current === APP_STATES.PAUSED;
  if(ctx.state !== "running" && !userPaused) App.ui.showAudioBanner();
  else if(ctx.state === "running") App.ui.hideAudioBanner();
};
- 배너: 화면 위 가운데 "소리가 멈췄어요 · 눌러서 다시 켜기". 클릭 핸들러 안에서 ctx.resume() (사용자 제스처 필수)
- iOS 전화·Siri 인터럽트("interrupted" 상태) 대응

## 2-8. selftest 추가
T2.1 normalizeLoopEvents(dur 2000): t=2300 → 300, t=1980 → 0, t=−20 → 0, 같은 악기 10ms 간격 2개 → 1개   (K2.1 known 해제)
T2.2 lockedLoopLength(raw, 2000, 250): 4100 → 4000, 4600 → 6000, 900 → 2000, 4250 → 4000, 4251 → 6000
T2.3 LoopScheduler 계획을 순수 함수 planLoopEvents(events, loopDur, startTime, fromSec, toSec)로 분리
     F09 재현 입력(2,000ms 루프 + 2,300ms 이벤트)으로 20루프 계획 → 시각 단조 증가, 모든 이벤트가 자기 루프 구간 안
T2.4 quantizeEvents(bpm 120, stepsPerBeat 4): t=130 → 125 (strength 1), 127.5 (strength 0.5)
T2.5 nextPatternName(["패턴 1"…"패턴 13", "내 비트"]) → "패턴 14", [] → "패턴 1"
T2.6 importPattern 거부: 알 수 없는 pieceId / events 3,000개 / gain "loud" / durMs 0 / 파일 300KB → 각각 사유 문자열
     이름 60자 → 30자로 절삭되어 통과
T2.7 migrateV1toV2(MemoryBackend): v1 offsetMs 30 → v2 inputOffsetMs 30, 패턴에 id·meter 추가, v1 키 유지, 두 번째 호출 false
T2.8 nextDownbeatAfter: anchor {time 10, beat 0}, bpm 120, 4/4 → after(10.3) = 12.0 / anchor beat 2 → after(10.3) = 11.0

## 금지
- JudgeEngine·KIT·그루브 데이터 수정 금지.

## 수용 기준
- [ ] T2.1~T2.8 PASS, K2.1 known 해제
- [ ] ♩=120 메트로놈 ON으로 2.4마디 녹음 → 루프 20회 동안 메트로놈과 어긋남 없음 👀 (debug 지연 ≤ 5ms)
- [ ] 녹음 버튼을 누르면 다음 마디 첫 박부터 기록된다
- [ ] 패턴 50개에서 안내 모달, 이름 변경·삭제·되돌리기·내보내기·가져오기 동작
- [ ] v1 데이터가 있는 브라우저에서 첫 실행 시 기록·패턴·설정이 그대로 보인다
- [ ] 개발자 도구에서 AudioContext를 suspend → 배너 표시 → 누르면 복구
멈추고 보고한다.
````

⚠️ **흔한 실패**
- BPM 슬라이더가 `metronome.bpm = v`를 직접 바꾸면 anchor가 갱신되지 않아 다운비트 계산이 틀어진다. 반드시 `setBpm()`을 거친다.
- 정규화를 재생 시점에만 하고 저장 시점에 빠뜨리면, 불러온 패턴에서 F09가 재발한다.

---

### Phase 3 — 히트존·레이아웃·모바일

**목표**: 어떤 화면에서든 보이는 곳을 치면 그 악기가 울리고, 휴대폰 가로 화면에서도 그루브 배우기를 손가락으로 연주할 수 있게 한다.
**해결**: F14 F15 F16 F17 F18 F19 F20 F21

````markdown
# [Phase 3] 히트존·레이아웃·모바일 (F14–F21)

## 컨텍스트
CLAUDE.md 규칙. KIT 값은 절대 바꾸지 않는다 — 겹침·잘림은 레이아웃·보조 히트존·라벨 앵커로 해결한다.
실측 근거: docs/UPGRADE_PLAN_v2.md 부록 C(PHOTO_KIT), §1.6(뷰포트).

## 3-1. PHOTO_KIT 교체 (F14)
부록 C 측정값으로 전체 교체. 좌표 규칙은 기존과 같다 (x·y = 사진 표시 영역 비율, r = 사진 폭 비율).
const PHOTO_KIT = {
  hihat:    { x: 0.092, y: 0.555, r: 0.084 },
  kick:     { x: 0.476, y: 0.125, r: 0.055 },   // 스플래쉬 위로 드러난 킥 셸 상단. 페달·셸 띠는 HIT_EXTRA가 보완
  snare:    { x: 0.282, y: 0.602, r: 0.091 },
  tomHigh:  { x: 0.364, y: 0.364, r: 0.081 },
  tomMid:   { x: 0.580, y: 0.355, r: 0.079 },
  tomFloor: { x: 0.690, y: 0.589, r: 0.109 },
  crash16:  { x: 0.184, y: 0.333, r: 0.115 },
  crash18:  { x: 0.696, y: 0.244, r: 0.119 },
  ride:     { x: 0.857, y: 0.436, r: 0.117 },
  splash:   { x: 0.470, y: 0.240, r: 0.065 }
};
교체 후 ?debug=1 → 설정에서 실사 이미지 → C 키 오버레이 스크린샷을 보고서에 첨부한다.
원이 헤드·심벌과 어긋나 보이면 CalibrationTool로 ±0.01 이내에서만 미세 조정한다.

## 3-2. 보조 히트존 (F14, F15)
const HIT_EXTRA = {
  vector: [
    { pieceId: "kick", z: 4, rectFromGeom: g => ({ x: g.cx - g.r * 0.22, y: g.cy + g.r * 1.0, w: g.r * 0.44, h: g.r * 0.62 }) }   // 그려진 페달
  ],
  photo: [
    { pieceId: "kick", z: 4, rect: { x: 0.445, y: 0.445, w: 0.060, h: 0.210 } },   // 페달 (x·w = 사진 폭 비율, y·h = 사진 높이 비율)
    { pieceId: "kick", z: 0, rect: { x: 0.345, y: 0.078, w: 0.255, h: 0.080 } }    // 킥 셸 상단 띠 (z 0: 심벌·탐이 우선)
  ]
};
hitTest(px, py){
  let best = null, bestZ = -1, bestD = Infinity;
  const consider = (pid, z, d) => { if(z > bestZ || (z === bestZ && d < bestD)){ best = pid; bestZ = z; bestD = d; } };
  for(const pid of PIECE_IDS){
    const g = this.geom(pid), d = Math.hypot(px - g.cx, py - g.cy);
    if(d <= g.r * 1.06 + 4) consider(pid, KIT[pid].z, d);
  }
  for(const ex of this.extraZones()){             // layout 때 캔버스 px 사각형으로 변환해 캐시한 목록
    if(px >= ex.x && px <= ex.x + ex.w && py >= ex.y && py <= ex.y + ex.h) consider(ex.pieceId, ex.z, ex.w + ex.h);
  }
  return best;
}
- 사각형의 비교 거리(ex.w + ex.h)를 원보다 불리하게 둬서, 같은 z에서는 원이 우선한다.
- 키 가이드가 켜져 있으면 페달 위에 작은 "2" 뱃지를 그린다 (벡터·사진 공통).
- CalibrationTool: 사각형 존도 선택·드래그·모서리 리사이즈, 내보내기 JSON에 포함.

## 3-3. 콘텐츠 경계 기반 레이아웃 (F17)
CONFIG.labelAllowance = 0.03   // 라벨 높이 여유 (폭 비율)
function kitContentBounds(){
  const aspect = CONFIG.refH / CONFIG.refW;                 // 0.625
  const b = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  for(const id of PIECE_IDS){
    const k = KIT[id], rx = k.r, ry = k.r / aspect;          // r은 폭 비율 → 높이 비율로 환산
    b.minX = Math.min(b.minX, k.x - rx); b.maxX = Math.max(b.maxX, k.x + rx);
    b.minY = Math.min(b.minY, k.y - ry); b.maxY = Math.max(b.maxY, k.y + ry + CONFIG.labelAllowance / aspect);
  }
  return b;                                                  // 현재 KIT 기준 maxX = 1.015 (라이드)
}
layout()의 16:10 맞춤 부분 교체
  const B = kitContentBounds(), cw = B.maxX - B.minX, ch = B.maxY - B.minY, aspect = CONFIG.refH / CONFIG.refW;
  let kw = (area.w * 0.98) / cw;
  if(kw * aspect * ch > area.h * 0.98) kw = (area.h * 0.98) / (aspect * ch);
  if(!portrait && W >= 1000) kw = Math.min(kw, 1280);
  const kh = kw * aspect;
  App.kit.setViewport({ x: area.x + (area.w - kw * cw) / 2 - B.minX * kw,
                        y: area.y + (area.h - kh * ch) / 2 - B.minY * kh, w: kw, h: kh });
어프로치 링 시작 반경은 화면 가장자리까지 거리로 제한
  const edge = Math.min(g.cx - area.x, area.x + area.w - g.cx, g.cy - area.y, area.y + area.h - g.cy);
  const startR = Math.min(g.r * 2.35, g.r + App.kit.rect.w * 0.115, Math.max(g.r + 6, edge));

## 3-4. 라벨 앵커 (F20)
const LABEL_ANCHORS = {
  vector: { kick: { mode: "inside-top", k: 0.74 }, crash18: { mode: "left" }, default: { mode: "below" } },
  photo:  { kick: { mode: "above" }, default: { mode: "below" } }
};
위치 (fs = 라벨 글자 크기, labelW = 뱃지 + 이름 전체 폭)
- below      (cx, cy + r + fs × 1.15)     ← 기존
- above      (cx, cy − r − fs × 0.9)
- inside-top (cx, cy − r × k)
- left       (cx − r − 8 − labelW / 2, cy)
debug 전용 auditLabels(): 라벨 사각형끼리의 겹침, z가 더 높은 악기 원과의 겹침 목록을 반환한다.

## 3-5. 모바일 레이아웃 (F16, F18, F19)
layout() 시작부에서 JS가 상태 클래스를 결정한다 (미디어쿼리 대신 → 캔버스 계산과 항상 일치)
  const compact = W < 720 || H < 520;
  const guideSide = st === "grooveGuide" && W > H && H <= 520;
  document.body.classList.toggle("compact-ui", compact);
  document.body.classList.toggle("guide-side", guideSide);
  if(guideSide){ const pw = $("#panel-guide").offsetWidth; area.x = pw; area.w = W - pw; top = 0; }

A) 가로 저높이 그루브 배우기 — 가이드 패널을 왼쪽 사이드로
body.guide-side #panel-guide{ top:0; bottom:0; left:0; right:auto; width:min(44vw, 400px); height:auto; min-height:0;
  border-bottom:0; border-right:1.5px solid var(--line); padding:8px 10px; }
body.guide-side .guide-controls .btn, body.guide-side .speed-btns button{ font-size:12px; padding:6px 9px; }
body.guide-side .seq-cell{ min-height:14px; min-width:0; }
→ 844×390 기대값: 패널 약 371px, 드럼세트 폭 약 457px, 킥 반지름 약 68px

B) 세로 그루브 배우기 — 패널 높이 자동
body:not(.guide-side) #panel-guide{ height:auto; max-height:45vh; min-height:0; }

C) 시퀀서 마디 줄바꿈 모드
- build() 때 perCell = (#seq-wrap.clientWidth − 80) / groove.steps. perCell < CONFIG.seq.minCellPx(16)면 barWrap 모드
- barWrap: 마디마다 [마디 번호 행 + 악기 행들] 블록을 세로로 쌓고, 열 수 = 한 마디 스텝 수
- 플레이헤드가 새 마디로 넘어가면 그 블록을 scrollIntoView({ block: "nearest", behavior: 모션 줄이기 ? "auto" : "smooth" })
- 줄바꿈이 아니면서 가로로 넘치면, 박이 바뀔 때 scrollLeft를 조정해 플레이헤드 열이 30% 위치에 오게 한다

D) 컴팩트 자유 연주 툴바 (body.compact-ui)
- 보이는 것: [←] [메트로놈 켜기/끄기] [♩90 칩] [● 녹음] [▶] [⋯]
- ⋯ 팝오버: 지우기, 저장, 패턴 보관함, 박자 맞춤, 키 가이드
- ♩ 칩 팝오버: 슬라이더, −5 −1 +1 +5, [탭 템포]
- 툴바 높이 ≤ 56px
function tapTempo(tapsMs){
  const recent = tapsMs.slice(-5);
  if(recent.length < 2) return null;
  const iv = []; for(let i = 1; i < recent.length; i++) iv.push(recent[i] - recent[i - 1]);
  if(Math.max(...iv) > 2000) return null;
  return Math.max(40, Math.min(220, Math.round(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length))));
}

E) 토스트 규칙
- "가로 화면 권장" 토스트는 자유 연주·배우기·게임에서만, 세션당 1회
- 세로 패드가 보이면 토스트는 화면 위쪽에 표시 (패드·주요 버튼을 가리지 않게)

## 3-6. 홈 히어로 (F21)
- #home-hero img { mix-blend-mode: multiply; } 로 흰 배경을 크림색에 녹인다.
  스크린샷이 탁해 보이면 배경을 투명하게 오려낸 WebP 에셋이 필요하다고 보고서에 적는다 (에셋 작업은 사람이 한다).
- 홈·선택·결과 화면에서는 캔버스를 매 프레임 다시 그리지 않는다 (마지막 프레임 유지 → 블러 배경은 그대로). 본격 렌더 게이팅은 Phase 4.

## 3-7. selftest 추가
T3.1 사진 모드: 10개 악기 PHOTO_KIT 중심 탭 → 그 악기   (K3.1 known 해제)
T3.2 사진 모드: 페달 사각형 중심, 셸 띠 왼쪽(x 0.36, y 0.12)·오른쪽(x 0.58, y 0.12) → kick
T3.3 벡터 모드: 페달 사각형 중심 → kick, 10개 악기 중심 → 그 악기
T3.4 벡터 모드, 뷰포트 5종(1440×900, 1366×768, 1024×768, 844×390, 390×844) × 상태(자유 연주, 그루브 배우기):
     모든 악기 원이 캔버스 안 (가장자리 여백 ≥ 0)   (K3.2 known 해제)
T3.5 auditLabels(): 1440×900, 844×390에서 라벨끼리 겹침 0
T3.6 tapTempo([0, 500, 1000, 1500]) → 120, [0, 3000] → null, [0, 200, 400] → 220 (상한)
T3.7 844×390 그루브 배우기: 킥 반지름 ≥ 40px, 드럼세트 폭 ≥ 420px

## 금지
- KIT 값 변경, 판정 로직 변경 금지.

## 수용 기준
- [ ] T3.1~T3.7 PASS, K3.1·K3.2 known 해제
- [ ] 사진 모드 C 오버레이 스크린샷: 모든 원이 헤드·심벌과 일치 👀
- [ ] 844×390 그루브 배우기에서 드럼세트를 손가락으로 연주할 수 있다 👀 (실기기 1대 이상)
- [ ] 390×844 자유 연주에서 라이드가 잘리지 않는다
- [ ] 32스텝 그루브를 세로 화면에서 따라갈 수 있다 (줄바꿈 또는 자동 스크롤)
- [ ] 컴팩트 툴바 높이 ≤ 56px, 기존 기능 모두 접근 가능
멈추고 보고한다.
````

⚠️ **흔한 실패**
- 라이드 잘림을 고치려고 `KIT.ride.x`를 줄이면 규칙 위반이고 T0.2가 실패한다. 반드시 `kitContentBounds()`로 해결한다.
- `guide-side` 클래스를 CSS 미디어쿼리로만 처리하면 JS의 캔버스 영역 계산과 어긋나 드럼세트가 패널 밑에 깔린다. 클래스 결정은 `layout()` 한 곳에서 한다.

---

### Phase 4 — 성능·로딩·오디오 품질

**목표**: 학원 크롬북·저사양 태블릿에서도 버벅임 없이 뜨고 연주되며, 여러 악기를 동시에 쳐도 소리가 깨지지 않게 한다.
**해결**: F21 F22 F23 F24 F25 F26

````markdown
# [Phase 4] 성능·로딩·오디오 품질 (F21–F26)

## 컨텍스트
CLAUDE.md 규칙. 실측: 부팅 404 13건, 1.92MB PNG 대기, 게임 중 프레임당 getComputedStyle 47회, 리미터 없음, Pretendard 미로드.

## 4-1. 에셋 매니페스트 v2 — 404 제거 (F22)
const ASSETS = {
  images: {
    homeHero:  { src: "assets/img/kit-topview-1000.webp", fallback: "assets/img/kit-flat.png", enabled: true, load: "idle" },
    skinPhoto: { src: "assets/img/kit-topview-1448.webp", fallback: "assets/img/kit-flat.png", enabled: true, load: "onDemand" }
  },
  audio: {
    kick:     { src: "assets/sfx/kick.wav",         enabled: false },
    snare:    { src: "assets/sfx/snare.wav",        enabled: false },
    hihat:    { src: "assets/sfx/hihat-closed.wav", enabled: false },
    tomHigh:  { src: "assets/sfx/tom-high.wav",     enabled: false },
    tomMid:   { src: "assets/sfx/tom-mid.wav",      enabled: false },
    tomFloor: { src: "assets/sfx/tom-floor.wav",    enabled: false },
    crash16:  { src: "assets/sfx/crash-16.wav",     enabled: false },
    crash18:  { src: "assets/sfx/crash-18.wav",     enabled: false },
    ride:     { src: "assets/sfx/ride.wav",         enabled: false },
    splash:   { src: "assets/sfx/splash.wav",       enabled: false }
  }
};
- enabled:false 항목은 요청하지 않는다. README 에셋 가이드: "파일을 넣고 enabled를 true로 바꾸세요"
- AssetLoader는 실제로 요청한 URL을 this.requested에 기록한다 (selftest용)
- load "idle" → 홈 표시 후 requestIdleCallback(없으면 setTimeout 200ms), "onDemand" → 설정에서 실사 이미지를 고를 때
  로딩 중 옵션 문구 "실사 이미지 (불러오는 중…)"
- WebP 실패 시 fallback PNG로 1회 재시도
- favicon: <head>에 인라인 SVG 데이터 URI (별도 파일 없음)
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cellipse cx='32' cy='44' rx='24' ry='9' fill='%23c62828'/%3E%3Crect x='8' y='24' width='48' height='20' fill='%23c62828'/%3E%3Cellipse cx='32' cy='24' rx='24' ry='9' fill='%23fdf6ec' stroke='%239c9486' stroke-width='2'/%3E%3C/svg%3E">

WebP 변환 (저장소 루트에서 1회 실행 후 결과 커밋, PNG 원본은 fallback으로 유지)
python3 - <<'PY'
from PIL import Image
im = Image.open("assets/img/kit-flat.png").convert("RGB")
im.save("assets/img/kit-topview-1448.webp", "WEBP", quality=80, method=6)
t = im.copy(); t.thumbnail((1000, 1000)); t.save("assets/img/kit-topview-1000.webp", "WEBP", quality=80, method=6)
PY
실측(q80): 1,448px ≈ 86KB, 1,000px ≈ 48KB. 비율 좌표계라 PHOTO_KIT 값은 그대로 쓴다.

## 4-2. 부팅 흐름 (F23)
- boot(): 코어 초기화 → layout → 홈 전환까지 이미지·오디오 로딩을 기다리지 않는다. "최소 노출 600ms" 규칙 삭제
- 부팅 화면은 코어 초기화가 150ms를 넘길 때만 보인다
- 히어로 이미지는 로드되면 opacity 0 → 0.9 페이드인 (모션 줄이기면 즉시)

## 4-3. 렌더 캐시·온디맨드 렌더 (F21, F24)
A) 폰트 문자열 캐시
   App.font = getComputedStyle(document.body).fontFamily 는 boot와 document.fonts.ready 때만 계산.
   렌더 코드의 getComputedStyle 호출은 전부 App.font로 교체한다.
B) 정적 레이어
   KitRenderer.buildCaches(): layout()·렌더 모드 변경·폰트 로드·DPR 변경 때 호출
   - bgLayer: 캔버스 크기 오프스크린에 러그·스로운·(벡터) 페달을 1회 그림
   - sprites[pid]: 악기별 오프스크린, 쉬는 상태의 드럼/심벌(스네어는 스틱 포함)을 1회 그림
       const size = Math.ceil(g.r * 2.3 * dpr), c = makeCanvas(size, size), x = c.getContext("2d");
       x.setTransform(dpr, 0, 0, dpr, size / 2, size / 2);          // 중심이 원점
       KIT[pid].type === "drum" ? this._drawDrum(x, pid, g.r, REST_FX) : this._drawCymbal(x, pid, g.r, REST_FX);
   - 매 프레임: drawImage(bgLayer) → z 순서로 translate(cx, cy)·rotate(rot)·scale(scale) 후
       drawImage(sprite, −size/(2·dpr), −size/(2·dpr), size/dpr, size/dpr)
   - 드럼 헤드 밝아짐(headBright): globalCompositeOperation "lighter", 반지름 0.86r 흰 원, alpha = headBright × 0.6
   - 라벨·글로우·리플·어프로치 링만 매 프레임 벡터로 그린다
C) 온디맨드 렌더
   function needsRender(){
     const st = App.state.current;
     if(["freeplay", "grooveGuide", "gameCountdown", "gamePlaying"].includes(st)) return true;
     return App.particles.parts.length > 0 || App.kit.isAnimating() || (App.calib && App.calib.on) || App.forceFrames > 0;
   }
   - 상태 전환·layout 때 App.forceFrames = 2. 홈·선택·결과·일시정지는 활동이 없으면 그리지 않는다.
D) 품질 자동 조정
   - DPR 상한 2. 연주 상태에서 3초 동안 프레임 p95 > 22ms면 App.quality = "low"
     (파티클 40%, DPR 상한 1.5, 리버브 끄기) + 토스트 "화면이 버벅여서 가벼운 모드로 바꿨어요 (설정에서 변경)"
   - 설정 "그래픽 품질: 자동 / 높음 / 가벼움"
E) ?debug=1 성능 오버레이: FPS, 프레임 ms 평균·p95(최근 120프레임), 파티클 수, 프레임당 getComputedStyle 호출 수(debug에서만 후킹)

## 4-4. 오디오 체인 (F25)
AudioEngine.init()
  sfxGain → limiter → masterGain → destination
  metronomeGain → masterGain          (클릭은 리미터를 거치지 않는다 — 드럼이 커도 박이 눌리지 않게)
  this.limiter = ctx.createDynamicsCompressor();
  this.limiter.threshold.value = -8; this.limiter.knee.value = 4; this.limiter.ratio.value = 12;
  this.limiter.attack.value = 0.002; this.limiter.release.value = 0.2;

리버브 센드 (설정 "공간감: 끄기 / 약하게(기본) / 보통")
  function makeImpulse(ctx, seconds = 1.1, decay = 3.0){
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for(let c = 0; c < 2; c++){ const d = buf.getChannelData(c);
      for(let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  CONFIG.reverbLevels = { off: 0, low: 0.10, mid: 0.20 };
  this.reverb = ctx.createConvolver(); this.reverb.buffer = makeImpulse(ctx);
  this.reverbSend = ctx.createGain(); this.reverbSend.gain.value = CONFIG.reverbLevels[settings.reverb || "low"];
  this.reverbSend.connect(this.reverb); this.reverb.connect(this.limiter);
  드럼 보이스 출력(DrumSynth._out, 샘플 재생 게인)은 세션 버스(없으면 sfxGain)와 reverbSend 두 곳에 연결한다.

iOS: if(navigator.audioSession){ try{ navigator.audioSession.type = "playback"; }catch(e){} }   (기능 감지 후에만)

샘플 정책 — assets/sfx/LICENSES.md 신설
- 출처 불명 샘플 금지. 직접 녹음 또는 CC0처럼 재배포 가능한 라이선스만 사용하고, 파일별 출처·라이선스·가공 내역을 기록한다.
- 규격: 44.1 또는 48kHz, 모노, 16bit, 피크 −1 dBFS, 앞 무음 ≤ 2ms, 길이 드럼 ≤ 1.5초 / 심벌 ≤ 3초

## 4-5. 폰트 (F26)
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" as="style" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
- CSS --font 첫 항목 'Pretendard Variable' 유지. 오프라인·file://에서 실패하면 시스템 폰트로 자연 폴백
- document.fonts.ready 이후 App.font 갱신 + buildCaches() (캔버스 라벨에 반영)

## 4-6. selftest 추가
T4.1 (debug) 게임 상태로 renderFrame 60회 호출 동안 getComputedStyle 호출 0
T4.2 홈 상태 2초 동안 실제 그리기 횟수 ≤ 3 (App.drawCount 계측)
T4.3 AssetLoader.requested에 enabled:false 오디오 URL이 없다
T4.4 makeImpulse(new OfflineAudioContext(2, 44100, 44100)) → 채널 2, 길이 48,510, 모든 샘플 |x| ≤ 1
T4.5 buildCaches() 후 sprites 10개, 각 크기 = ceil(r × 2.3 × dpr)

## 수용 기준
- [ ] T4.1~T4.5 PASS
- [ ] 개발자 도구 Network: 404 0건
- [ ] 첫 화면 전송량(폰트 제외) ≤ 250KB, 로컬 서버에서 홈 표시 ≤ 400ms
- [ ] debug 오버레이: 데스크톱 게임 중 프레임 p95 ≤ 8ms, 중급 안드로이드 55fps 이상 👀
- [ ] 10개 악기 악센트 동시 3연타 시 마스터 피크 < 0 dBFS
      (debug 메뉴 "오디오 스트레스 테스트": 마스터 뒤 AnalyserNode의 최대 절대값 표시)
- [ ] Pretendard 적용 스크린샷 (Windows 또는 macOS)
멈추고 보고한다.
````

⚠️ **흔한 실패**
- 스프라이트를 DPR 1로 만들고 캔버스는 DPR 2로 그리면 레티나에서 흐려진다. 스프라이트 크기에 반드시 `dpr`을 곱한다.
- `needsRender()`가 false인 동안 `update()`까지 멈추면 파티클·애니메이션 타이머가 쌓였다가 한꺼번에 튄다. 멈추는 것은 그리기뿐이다.

---

### Phase 5 — 연습 도구

**목표**: "천천히 → 구간만 → 파트 나눠서 → 목표 속도까지"라는 실제 드럼 레슨 흐름을 앱 안에서 그대로 할 수 있게 한다.
**해결**: F30

````markdown
# [Phase 5] 연습 도구 — 템포 트레이너 · 구간 반복 · 파트 역할 · 카운팅 (F30)

## 컨텍스트
CLAUDE.md 규칙. Phase 1의 JudgeEngine·Clock·세션 버스, Phase 2의 스케줄러 규칙이 있다.

## 5-1. 연습 설정 유지 & 속도 슬라이더
- 결과 payload에 연습 설정 전체를 담는다: { speed, bars, roles, trainer }
  결과 화면 "다시 하기"·"따라하기로 연습"은 이 설정을 복원한다 (GuideMode.enter()가 speed를 1로 덮어쓰지 않게).
- 속도 UI: 슬라이더 40~120% (step 5) + 프리셋 70·85·100. 표시는 실제 템포 "♩=62 (70%)"
- 결과 화면에 연습 조건 표시: "70% · 마디 3–4 · 킥만 내가"

## 5-2. 공용 순수 함수
function parseMeter(meter = "4/4"){
  const [n, d] = String(meter).split("/").map(Number);
  if(d === 8 && n % 3 === 0 && n > 3) return { label: meter, num: n, den: d, beatsPerBar: n / 3, compound: true };
  return { label: meter, num: n || 4, den: d || 4, beatsPerBar: n || 4, compound: false };
}
function sliceGroove(g, fromBar, toBar){          // 1부터 시작, 양 끝 포함
  const M = parseMeter(g.meter), perBar = M.beatsPerBar * g.stepsPerBeat;
  const a = (fromBar - 1) * perBar, b = toBar * perBar, pattern = {};
  for(const [pid, s] of Object.entries(g.pattern)) pattern[pid] = s.slice(a, b);
  return { ...g, id: `${g.id}#${fromBar}-${toBar}`, bars: toBar - fromBar + 1, pattern };
}
function planNextSpeed(speed, loopAcc, t){        // t = { target, step, upAcc, downAcc, min }
  const r = x => Math.round(x * 100) / 100;
  if(loopAcc >= t.upAcc) return Math.min(t.target, r(speed + t.step));
  if(loopAcc < t.downAcc) return Math.max(t.min, r(speed - t.step));
  return speed;
}
CONFIG.trainer = { start: 0.7, target: 1.0, step: 0.05, upAcc: 90, downAcc: 70, min: 0.5, cleanLoopsToFinish: 2 };
※ parseMeter는 이번 Phase에서 만들고 Phase 6에서 그대로 쓴다. meter가 없는 기존 그루브는 "4/4"로 처리된다.

## 5-3. PracticeSession — 루프 단위 스케줄 엔진
템포 트레이너·구간 반복·파트 역할이 모두 이 엔진을 쓴다.
class PracticeSession {
  constructor({ groove, bars = null, roles, trainer = null, speed = 1 }){ … }
  // bars: [from, to] 또는 null(전체) · roles: { pieceId: "me" | "app" | "off" } · trainer: null 또는 CONFIG.trainer 복사본
}
동작
1) g = bars ? sliceGroove(groove, ...bars) : groove
   loopMs(s) = g.steps × 60000 / (g.bpm × s) / g.stepsPerBeat
2) t0 = planCountIn(...).gridStart, loopStart[0] = 0
3) 루프 k 노트 = buildNotes(g, s_k)를 loopStart[k]만큼 민 것 중 roles === "me"인 악기만 → engine.appendNotes(notes, mult)
   appendNotes는 새 노트와 직전 루프의 같은 악기 인접 노트의 판정창만 다시 계산한다.
4) 루프 k의 "app" 악기 이벤트는 ScheduleQueue에 절대 시각으로 넣는다. "off" 악기는 소리·판정 모두 없다.
5) 결정 시점: nowMs ≥ loopEnd_k − max(CONFIG.approachMs, 400)
   loopAcc = 루프 k에서 이미 판정된 노트의 정확도
   s_{k+1} = trainer ? planNextSpeed(s_k, loopAcc, trainer) : s_k
   → 루프 k+1 노트·앱 이벤트 추가 + App.metronome.setTempoAt(t0 + loopEnd_k / 1000, g.bpm × s_{k+1})
6) 종료: trainer가 있으면 target 속도에서 loopAcc ≥ upAcc를 cleanLoopsToFinish번 연속 달성 → 축하 연출 +
   "템포 달성" 기록(그루브별 최고 달성 속도). trainer가 없으면 사용자가 [정지]할 때까지 반복.

ScheduleQueue — 가변 템포용 절대 시각 큐
class ScheduleQueue {
  constructor(audio){ this.audio = audio; this.q = []; this.visual = []; this.timer = null; this.bus = null; }
  enqueue(evs){ this.q.push(...evs); this.q.sort((a, b) => a.t - b.t); }      // { t: 오디오 초, pieceId, gain, open }
  start(){ this.bus = this.audio.createSessionBus(); this.timer = setInterval(() => this._tick(), 25); }
  stop(){ clearInterval(this.timer); this.q.length = 0; this.visual.length = 0; if(this.bus) this.audio.closeSessionBus(this.bus); }
  _tick(){
    const now = this.audio.now(), horizon = now + 0.12;
    while(this.q.length && this.q[0].t < horizon){
      const e = this.q.shift();
      if(e.t < now - CONFIG.lateSkipSec) continue;
      this.audio.play(e.pieceId, { gain: e.gain, when: e.t, bus: this.bus, open: e.open });
      this.visual.push(e);
    }
  }
}
(Phase 1에서 Metronome·LoopScheduler에 넣은 세션 버스 코드를 AudioEngine.createSessionBus()/closeSessionBus()로 모은다.)

Metronome.setTempoAt(atSec, bpm)
- this._tempo에 { at, bpm }를 시각순 저장. _tick에서 박을 예약하기 전에
  while(this._tempo.length && this._tempo[0].at <= this._nextTime + 0.002){
    const c = this._tempo.shift(); this._nextTime = c.at; this.bpm = c.bpm; this.anchor = { time: c.at, beat: this._beat };
  }
- 루프 경계는 항상 마디 경계이므로 박 번호(강박 위치)가 이어진다.

## 5-4. 구간 반복 UI
- 시퀀서 위에 마디 번호 행 추가 (줄바꿈 모드에서는 블록 머리글)
- 클릭 = 그 마디 선택, Shift+클릭 또는 두 번째 탭 = 범위 확장, [구간 해제] 칩
- 선택 구간 배경 강조. 들어보기·따라하기 모두 구간만 반복

## 5-5. 파트 역할 — 마이너스 원
- 시퀀서 각 행 라벨 옆 역할 칩: 🥁 내가 → 🔊 앱이 → 🔇 끄기 (순환)
- 프리셋: "전부 내가" / "킥만 내가" / "손(킥 제외)만 내가" / "하이햇만 내가"
- 들어보기: me·app은 재생, off는 음소거 (솔로·뮤트처럼 사용)
- 따라하기: me만 판정, app은 자동 연주, off는 없음. 점수·정확도는 me 노트만 집계
- 도움말에 안내 추가: "노트북 키보드는 여러 키를 동시에 누르면 일부가 입력되지 않을 수 있어요. 파트를 나눠 연습해 보세요."

## 5-6. 카운팅 행
function countLabels(g){
  const M = parseMeter(g.meter), spb = g.stepsPerBeat, perBar = M.beatsPerBar * spb, out = [];
  const SIMPLE = { 1: [""], 2: ["", "&"], 3: ["", "&", "a"], 4: ["", "e", "&", "a"] };
  for(let i = 0; i < g.bars * perBar; i++){
    const inBar = i % perBar;
    if(M.compound){                                   // 6/8·12/8은 8분음표 번호로 센다
      const stepPerEighth = spb / 3;                  // spb 3 → 1, spb 6 → 2
      out.push(inBar % stepPerEighth === 0 ? String(inBar / stepPerEighth + 1) : "&");
    }else{
      const sub = inBar % spb;
      out.push(sub === 0 ? String(inBar / spb + 1) : (SIMPLE[spb] || [])[sub] || "·");
    }
  }
  return out;
}
- 시퀀서 맨 아래 카운팅 행, 플레이헤드 칸 글자는 굵게. 설정 "카운팅 표시" 켜기(기본)/끄기

## 5-7. selftest 추가
T5.1 sliceGroove(money-beat, 2, 2): bars 1, 각 패턴 길이 8, 내용 = 원본 slice(8, 16)
T5.2 planNextSpeed: (0.7, 90) → 0.75 · (0.7, 89.9) → 0.7 · (0.7, 69.9) → 0.65 · (1.0, 95) → 1.0 · (0.5, 10) → 0.5
T5.3 루프 연결: 속도 [0.7, 0.75, 0.8] 3루프 → loopStart[k+1] = loopStart[k] + loopMs(s_k) (오차 < 0.01ms),
     루프 k 노트가 전부 [loopStart[k], loopStart[k+1]) 안
T5.4 역할 필터(money-beat, roles { kick: "me", 나머지 "app" }): 루프당 판정 노트 = 킥 4개, 앱 이벤트 = 하이햇 16 + 스네어 4
T5.5 countLabels: 4/4 spb4 앞 8개 = ["1","e","&","a","2","e","&","a"] · 6/8 spb3 한 마디 = ["1","2","3","4","5","6"] · 3/4 spb2 = ["1","&","2","&","3","&"]
T5.6 순수 시뮬레이션 simulateClicks({ start: 0, bpm: 120, beatsPerBar: 4, changes: [{ at: 4, bpm: 60 }], until: 8 }):
     0~4초 간격 0.5, 4초 이후 간격 1.0, 4초 박의 번호 8 (강박 유지)
T5.7 parseMeter("6/8") → beatsPerBar 2, compound true · "3/4" → 3, false · 인자 없음 → 4, false

## 수용 기준
- [ ] T5.1~T5.7 PASS
- [ ] 결과 → 다시 하기에서 속도·구간·역할이 유지된다
- [ ] 템포 트레이너: 70%에서 시작, 루프 정확도 90% 이상이면 5%씩 오르고, 메트로놈이 마디 경계에서 끊김 없이 바뀐다 👀
- [ ] 구간 반복·파트 역할·카운팅 행이 들어보기·따라하기 모두에서 동작한다
- [ ] "킥만 내가"에서 킥만 판정되고 나머지는 앱이 연주한다 👀
멈추고 보고한다.
````

⚠️ **흔한 실패**
- 루프를 미리 전부 펼쳐 두면 템포 트레이너가 다음 루프 속도를 바꿀 수 없다. 노트·앱 이벤트는 결정 시점에 한 루프씩만 추가한다.
- 판정창을 루프마다 따로 계산하면 루프 경계의 두 음(예: 마지막 16분 하이햇과 다음 루프 첫 하이햇)이 간격 상한을 벗어난다. `appendNotes`는 경계 양쪽 노트를 함께 다시 계산한다.

---

### Phase 6 — 박자·오픈 하이햇·드럼 악보

**목표**: 스텝 그리드 옆에 표준 드럼 악보를 보여 주고, 3/4·6/8 박자와 오픈 하이햇을 다룰 수 있게 한다. 악보 읽기는 드럼 교육의 중심 역량이다.
**해결**: F27 F28

````markdown
# [Phase 6] 박자·오픈 하이햇·드럼 악보 뷰 (F27, F28)

## 컨텍스트
CLAUDE.md 규칙. Phase 5의 parseMeter가 있다.

## 6-1. DSL v2
그루브 스키마
{ id, nameKo, unit?, tier, star, bpm, meter: "4/4", stepsPerBeat, bars, loops, desc, tip, pattern: { pieceId: "…" } }
패턴 문자: x 보통 · X 악센트 · g 고스트 · o 오픈 하이햇 · O 오픈 하이햇 악센트 · . 쉼 (공백·| 무시)
- meter 기본 "4/4". bpm은 박 단위 템포 (6/8·12/8은 점4분음표 기준)
- _normalize 검증 추가
  · o/O는 hihat 행에서만 허용
  · 단순 박자 stepsPerBeat ∈ {1, 2, 3, 4}, 겹박자(6/8·12/8) stepsPerBeat ∈ {3, 6}
  · bpm 40~220, bars 1~16, loops 1~16
  · steps = bars × beatsPerBar × stepsPerBeat
- 4/4 하드코딩 제거 (기준 커밋 라인): 948 Metronome.beatsPerBar 기본값 · 1043 LoopScheduler 강박 % 4 · 1150 steps ·
  1172 loopSec · 2166 녹음 barMs · 2248 시퀀서 마디선 · 2540 프리뷰 마디선 · 3204 자유 연주 박 표시 % 4
  → 모두 parseMeter(g.meter).beatsPerBar 또는 metronome.beatsPerBar 사용
- 자유 연주 메트로놈에 박자 선택(4/4·3/4·6/8) 추가. 6/8은 마디당 강박 클릭 2회 + 선택 시 8분 보조 클릭
- 카운트인 박 수 = beatsPerBar, Countdown 단어도 박 수만큼

## 6-2. 오픈 하이햇 — 소리·초크·입력·판정
DrumSynth에 추가
hihatOpen(t0, vel){
  const out = this._out(vel), srcs = [];
  const n = this._noise(t0, 1.0);
  const hp = this.ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6500;
  const bp = this.ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 9500; bp.Q.value = 0.6;
  const ng = this.ctx.createGain(); this._env(ng.gain, t0, 0.55, 0.85);
  n.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(out); srcs.push(n);
  [3520, 5270, 7040].forEach(f => {
    const o = this._osc("square", f, t0, 0.7), h = this.ctx.createBiquadFilter(), og = this.ctx.createGain();
    h.type = "highpass"; h.frequency.value = 4000; this._env(og.gain, t0, 0.012, 0.6);
    o.connect(h); h.connect(og); og.connect(out); srcs.push(o);
  });
  return { g: out, srcs, t: t0, choke: "hihat" };
}
AudioEngine.play(pieceId, { gain, when, bus, open })
- pieceId === "hihat"이면 새 소리 전에 choke:"hihat" 보이스를 t0 시점에 닫는다
    voice.g.gain.setTargetAtTime(0.0001, t0, 0.012); voice.srcs.forEach(s => { try{ s.stop(t0 + 0.1); }catch(e){} });
- open이면 buffers.hihatOpen(샘플 enabled 시) 또는 synth.hihatOpen, 아니면 기존 클로즈드. 클로즈드 보이스에도 choke:"hihat" 태그
- ASSETS.audio에 hihatOpen: { src: "assets/sfx/hihat-open.wav", enabled: false } 추가

입력 (1~0 키 매핑은 그대로)
- 키보드: Shift + 1 (넘패드 포함) → hitPiece("hihat", "key", gain, { evtTs, open: true })
- 터치: 하이햇 원에서 중심 거리 / r > CONFIG.openHatRingRatio(0.62) → open. 키 가이드 ON이면 바깥 링을 점선으로 표시
- 세로 패드: 첫 줄 6칸 [1][1 오픈][2][3][4][5], 둘째 줄 5칸 [6][7][8][9][0]
- MIDI 46·26 → open (Phase 7)

판정
- JudgeEngine.hit(pieceId, tMs, { open })의 노트 매칭은 타이밍으로만 한다.
  매칭된 노트의 open 여부가 입력과 다르면 note.artMismatch = true, stats.artMismatch++
- 설정 "오픈/클로즈까지 채점" (기본 끄기): 켜면 한 단계 강등 (perfect→great→good, good은 유지)
- 결과 화면 칩 "오픈·클로즈 틀림 n회"
시각화
- 시퀀서: .seq-cell.on.open{ background: transparent; box-shadow: inset 0 0 0 3px var(--cell); } (O는 테두리 4px)
- 어프로치 링: 오픈 노트는 키 숫자 옆에 작은 "○"

## 6-3. 드럼 악보 뷰 — VexFlow 4.2.5 지연 로드
악보 보기를 처음 켤 때만 불러오고, 실패하면 그리드로 폴백한다. (MIT 라이선스)
const VEXFLOW_URL = "https://cdn.jsdelivr.net/npm/vexflow@4.2.5/build/cjs/vexflow-bravura.js";   // UMD → window.Vex.Flow
function loadScriptOnce(url, timeoutMs = 8000){
  loadScriptOnce.cache ||= {};
  if(loadScriptOnce.cache[url]) return loadScriptOnce.cache[url];
  const p = new Promise((res, rej) => {
    const s = document.createElement("script");
    const to = setTimeout(() => rej(new Error("timeout")), timeoutMs);
    s.src = url; s.async = true; s.crossOrigin = "anonymous";
    s.onload = () => { clearTimeout(to); (window.Vex && window.Vex.Flow) ? res(window.Vex.Flow) : rej(new Error("Vex 없음")); };
    s.onerror = () => { clearTimeout(to); rej(new Error("load error")); };
    document.head.appendChild(s);
  });
  loadScriptOnce.cache[url] = p.catch(e => { delete loadScriptOnce.cache[url]; throw e; });
  return loadScriptOnce.cache[url];
}
실패 토스트: "악보 엔진을 불러오지 못해 그리드로 보여 드려요 (인터넷 연결을 확인해 주세요)"

기보 키 (부록 D. 앱 안 범례로도 표시)
const DRUM_NOTATION = {
  crash16:  { key: "a/5", head: "x2", up: true },
  crash18:  { key: "b/5", head: "x2", up: true },
  splash:   { key: "c/6", head: "x2", up: true },
  hihat:    { key: "g/5", head: "x2", up: true },
  ride:     { key: "f/5", head: "x2", up: true },
  tomHigh:  { key: "e/5", head: "",   up: true },
  tomMid:   { key: "d/5", head: "",   up: true },
  snare:    { key: "c/5", head: "",   up: true },
  tomFloor: { key: "a/4", head: "",   up: true },
  kick:     { key: "f/4", head: "",   up: false }
};
VexFlow 키 문자열: head가 있으면 "g/5/x2", 없으면 "c/5". 음표 옵션 clef: "percussion".

A) 그리드 → 박 단위 토큰 (VexFlow 비의존 순수 함수, selftest 대상)
const DUR = {
  "simple-1":   { 1: "q" },
  "simple-2":   { 1: "8", 2: "q" },
  "simple-3":   { 3: "q" },                                     // 박 안에 여러 음이면 셋잇단 경로
  "simple-4":   { 1: "16", 2: "8", 3: "8d", 4: "q" },
  "compound-3": { 1: "8", 2: "q", 3: "qd" },
  "compound-6": { 1: "16", 2: "8", 3: "8d", 4: "q", 6: "qd" }
};
const fitLen = (table, steps) => Object.keys(table).map(Number).filter(l => l <= steps).sort((a, b) => b - a)[0];

function beatTokens(g, voiceUp, barIdx, beatIdx){
  const M = parseMeter(g.meter), spb = g.stepsPerBeat, table = DUR[(M.compound ? "compound-" : "simple-") + spb];
  const s0 = (barIdx * M.beatsPerBar + beatIdx) * spb, s1 = s0 + spb;
  const pieces = PIECE_IDS.filter(p => g.pattern[p] && DRUM_NOTATION[p].up === voiceUp);
  const onsets = [];
  for(let s = s0; s < s1; s++){
    const hits = pieces.filter(p => g.pattern[p][s] !== ".").map(p => ({ pieceId: p, ch: g.pattern[p][s] }));
    if(hits.length) onsets.push({ step: s, hits });
  }
  const restType = voiceUp ? "rest" : "ghost";                 // 아래 성부(킥)의 빈 곳은 보이지 않는 GhostNote
  const tokens = [];
  const fillRest = (a, b) => { while(a < b){ const L = fitLen(table, b - a); tokens.push({ type: restType, start: a, steps: L }); a += L; } };
  // 셋잇단 경로: 단순 박자 + spb 3 + "박 첫 칸에 음 하나"가 아닌 경우
  if(!M.compound && spb === 3 && !(onsets.length === 1 && onsets[0].step === s0)){
    for(let s = s0; s < s1; s++){
      const o = onsets.find(x => x.step === s);
      const nextEmpty = s + 1 < s1 && !onsets.find(x => x.step === s + 1);
      if(o && nextEmpty){ tokens.push({ type: "note", start: s, steps: 2, hits: o.hits, tuplet: true }); s++; }   // 음 + 쉼 → 셋잇단 4분
      else if(o) tokens.push({ type: "note", start: s, steps: 1, hits: o.hits, tuplet: true });
      else tokens.push({ type: restType, start: s, steps: 1, tuplet: true });
    }
    return tokens;
  }
  if(!onsets.length){ fillRest(s0, s1); return tokens; }
  let cur = s0;
  onsets.forEach((o, i) => {
    if(o.step > cur) fillRest(cur, o.step);
    const end = i + 1 < onsets.length ? onsets[i + 1].step : s1;
    const L = fitLen(table, end - o.step);
    tokens.push({ type: "note", start: o.step, steps: L, hits: o.hits });
    if(o.step + L < end) fillRest(o.step + L, end);              // 표기할 수 없는 길이는 음 + 쉼표 (붙임줄 없음)
    cur = end;
  });
  return tokens;
}
토큰 → VexFlow 길이: tuplet이면 steps 1 → "8", 2 → "q" / 아니면 table[steps]. 쉼표는 끝에 "r" (예: "8r", "qdr").

B) VexFlow 렌더 — 아래 API 이름은 4.2.5 번들에서 존재를 확인했다
- const VF = await loadScriptOnce(VEXFLOW_URL)
- const renderer = new VF.Renderer(container, VF.Renderer.Backends.SVG); renderer.resize(width, height); const ctx = renderer.getContext();
- 마디마다 new VF.Stave(x, y, w). 줄 첫 마디 addClef("percussion"), 첫 마디 addTimeSignature(g.meter). stave.setContext(ctx).draw()
- 음표: new VF.StaveNote({ keys, duration, clef: "percussion", stem_direction: up ? 1 : -1 })
  위 성부 쉼표 keys ["b/4"], 아래 성부 빈 곳은 new VF.GhostNote({ duration })
- 점음표: VF.Dot.buildAndAttach([note], { all: true })
- 악센트(X·O): note.addModifier(new VF.Articulation("a>").setPosition(up ? VF.Modifier.Position.ABOVE : VF.Modifier.Position.BELOW))
- 오픈 하이햇(o·O): new VF.Articulation("ah") (작은 원), 위쪽
- 고스트(g): 해당 키 인덱스 i에만 note.addModifier(new VF.Parenthesis(VF.Modifier.Position.LEFT), i) 와 RIGHT 한 쌍
- 셋잇단: 같은 박의 tuplet 음표들로 new VF.Tuplet(notes, { num_notes: 3, notes_occupied: 2 })
- 빔: VF.Beam.generateBeams(notes, { groups: [new VF.Fraction(M.compound ? 3 : 1, M.compound ? 8 : 4)], stem_direction: up ? 1 : -1, beam_rests: false })
- 성부: new VF.Voice({ num_beats: M.num, beat_value: M.den }).setMode(VF.Voice.Mode.SOFT).addTickables(notes)
- new VF.Formatter().joinVoices([vUp, vDown]).format([vUp, vDown], stave.getNoteEndX() - stave.getNoteStartX() - 10)
- 그리기 순서: stave → voices(draw(ctx, stave)) → beams → tuplets
- 레이아웃: 컨테이너 폭 ≥ 640px면 한 줄 2마디, 좁으면 1마디. 줄 높이 120px
- API가 예상과 다르게 동작하면 node_modules가 아니라 vexflow 4.2.5 저장소의 tests 폴더 예제로 사용법을 확인한다

C) 플레이헤드 동기화
- 렌더 후 각 토큰 note.getAbsoluteX()를 start 스텝 좌표로 기록, 마디 끝은 stave.getNoteEndX()
- 스텝별 x는 기록된 점 사이 선형 보간 → SVG 위에 겹친 세로 막대를 이동 (시퀀서 플레이헤드와 같은 step 값)
- 줄이 바뀌면 해당 줄 scrollIntoView({ block: "nearest" })

D) UI
- 가이드 패널 보기 전환 [그리드] [악보] [둘 다] (설정에 기억)
- [범례]: 악기별 오선 위치를 작은 오선 + 한국어 이름으로 표시
- [악보 저장]: 컨테이너 SVG를 직렬화해 드럼비트_<그루브이름>.svg 다운로드
- 카운팅 행(Phase 5)을 악보 아래에도 표시

## 6-4. selftest 추가
T6.1 parseMeter: "4/4" → 4·단순, "3/4" → 3·단순, "6/8" → 2·겹, "12/8" → 4·겹
T6.2 _normalize v2: snare 행의 o → 거부 · 6/8에 stepsPerBeat 2 → 거부 · 4/4에 stepsPerBeat 6 → 거부 · 기존 12개 그루브의 steps·notesTotal이 이전과 같음
T6.3 3/4 그루브(부록 E waltz): loopSec = bars × 3 × 60 / bpm, 마디선 인덱스가 6의 배수, 메트로놈 강박이 3박마다 (순수 계산 함수로)
T6.4 beatTokens — 존재하는 전 그루브 × 모든 마디·박·성부에서
     (a) 토큰 steps 합 = stepsPerBeat
     (b) note 토큰 hits 수 총합 = DSL 온셋 총수 (악기별로도 일치)
     (c) 모든 토큰 길이가 DUR 표에 있거나 tuplet
T6.5 shuffle 1마디 1박 위 성부 토큰 = [note 2칸 tuplet, note 1칸 tuplet], 아래 성부 = [note 3칸("q")]
T6.6 (VexFlow를 불러올 수 있을 때만) money-beat·shuffle·funk-ghost 렌더 예외 0, SVG 노트헤드 수 = 온셋 수
     오프라인이면 SKIP으로 표시하고 게이트에서 제외

## 수용 기준
- [ ] T6.1~T6.6 PASS (T6.6은 온라인에서 1회 이상)
- [ ] money-beat·shuffle·funk-ghost 악보 스크린샷을 드럼 교재 표기와 비교 👀
      하이햇 x 머리 G5 · 스네어 C5 · 킥 F4 기둥 아래 · 16분 빔은 박 단위 · 셋잇단 3 표시 · 고스트 괄호 · 악센트 >
- [ ] 오픈 하이햇: Shift+1·바깥 링 터치·패드 버튼으로 소리 나고, 다음 클로즈드 하이햇이 소리를 끊는다 👀
- [ ] 오프라인에서 악보 보기 → 폴백 토스트 + 그리드 유지, 앱 정상 동작
- [ ] 3/4·6/8 메트로놈 강박이 맞다 👀
멈추고 보고한다.
````

⚠️ **흔한 실패**
- 16분음표를 박 경계를 넘겨 이어 쓰면(예: 8분 점음표가 다음 박으로 걸침) 교재 표기와 달라져 학생이 박을 못 센다. 토큰은 박 안에서만 만든다 — `beatTokens`가 박 단위인 이유다.
- VexFlow를 `<script>`로 head에 박아 넣으면 오프라인·file://에서 첫 화면이 멈춘다. 반드시 `loadScriptOnce`로 악보를 켤 때만 불러온다.
- 고스트 괄호를 `Parenthesis.buildAndAttach()`로 붙이면 같은 화음의 하이햇 머리까지 괄호가 붙는다. 키 인덱스를 지정해 스네어 머리에만 붙인다.

---

### Phase 7 — 전자드럼 MIDI 입력 & 강약 채점

**목표**: 학원 전자드럼을 USB로 연결해 연주·판정은 물론 고스트·악센트 세기까지 채점한다. 키보드로는 불가능했던 F29를 여기서 해결한다.
**해결**: F29 F31

````markdown
# [Phase 7] 전자드럼 MIDI 입력 & 강약 채점 (F29, F31)

## 컨텍스트
CLAUDE.md 규칙. 모든 MIDI 타격도 hitPiece()를 통과한다.

## 7-1. 지원 범위와 폴백
- Web MIDI는 크롬·엣지(데스크톱·안드로이드)에서 동작한다. Safari(iOS 포함)는 미지원
  → 버튼 비활성 + "이 브라우저는 전자드럼 연결을 지원하지 않아요 (크롬·엣지 권장)"
- https 또는 localhost에서만 시도. file://에서 실패하면 "로컬 서버나 배포 주소에서 열어 주세요"
- 권한 거부 시 "주소창의 사이트 설정에서 MIDI 권한을 허용해 주세요"

## 7-2. MidiInput
function parseMidi(data){                                   // 순수 함수
  if(!data || data.length < 2) return null;
  const st = data[0], type = st & 0xF0, ch = (st & 0x0F) + 1, d1 = data[1], d2 = data.length > 2 ? data[2] : 0;
  if(type === 0x90 && d2 > 0) return { type: "noteon", note: d1, vel: d2, ch };
  if(type === 0x80 || (type === 0x90 && d2 === 0)) return { type: "noteoff", note: d1, ch };
  if(type === 0xB0) return { type: "cc", cc: d1, value: d2, ch };
  if(type === 0xA0) return { type: "aftertouch", note: d1, value: d2, ch };
  return null;
}
class MidiInput {
  async connect(){
    if(!navigator.requestMIDIAccess) throw new Error("unsupported");
    this.access = await navigator.requestMIDIAccess({ sysex: false });
    this.access.onstatechange = () => this.bindInputs();
    this.bindInputs();
  }
  bindInputs(){
    for(const input of this.access.inputs.values()) input.onmidimessage = e => this.onMessage(e, input);
    App.ui.renderMidiDevices(this.access);                   // 연결·해제 즉시 목록 갱신
  }
  onMessage(e, input){
    const m = parseMidi(e.data);
    if(!m) return;
    this.monitor(m, input);                                  // 설정 화면 "최근 수신"
    if(m.type !== "noteon") return;                           // note-off·CC·애프터터치는 v1에서 무시
    const cfg = App.progress.midi;
    if(cfg.channel && m.ch !== cfg.channel) return;
    if(this.learnTarget){ this.finishLearn(m.note); return; }
    const hit = midiLookup(cfg.map, m.note, cfg);
    if(!hit) return;
    hitPiece(hit.pieceId, "midi", velToGain(m.vel), { evtTs: e.timeStamp, velocity: m.vel, open: hit.open, silent: cfg.muteAppSound });
  }
}
MIDI 이벤트 timeStamp도 performance 기준이므로 Phase 1의 Clock.eventToHeard 경로를 그대로 쓴다.

## 7-3. 노트 맵 (부록 F)
const MIDI_PRESETS = {
  gm: {        // General MIDI 퍼커션 표준
    kick: [35, 36], snare: [38, 40], hihat: [42], hihatOpen: [46], tomHigh: [48, 50], tomMid: [45, 47],
    tomFloor: [41, 43], crash16: [49], crash18: [57], ride: [51, 59, 53], splash: [55]
  },
  rolandTD: {  // Roland V-Drums 계열에서 흔한 기본값 예시. 모듈 설정에 따라 다르므로 학습 기능으로 확인한다
    kick: [36], snare: [38, 40, 37], hihat: [42, 22], hihatOpen: [46, 26], tomHigh: [48, 50], tomMid: [45, 47],
    tomFloor: [43, 58], crash16: [49, 55], crash18: [57, 52], ride: [51, 59, 53], splash: []
  }
};
function midiLookup(map, note, cfg){
  if(note === 44 && cfg.ignorePedalHihat) return null;        // 페달 하이햇은 기본 무시 (발 동작이 손 하이햇으로 판정되지 않게)
  if(map.hihatOpen && map.hihatOpen.includes(note)) return { pieceId: "hihat", open: true };
  for(const pid of PIECE_IDS) if(map[pid] && map[pid].includes(note)) return { pieceId: pid, open: false };
  return null;
}
저장: drumbeat.v2.midi = { preset: "gm", map, channel: 0, dyn: { ghostMax: 45, accentMin: 100 },
                          scoreDynamics: false, ignorePedalHihat: true, muteAppSound: false }

## 7-4. MIDI 학습
- 설정 → "전자드럼(MIDI)" 섹션: [연결] · 장치 목록 · 채널(전체/10) · 프리셋 · 악기별 학습 표 · 최근 수신 모니터(노트·세기·채널·매핑 결과)
- 악기별 [학습] → "패드를 한 번 쳐 주세요" → 받은 노트를 그 악기에 추가하고 다른 악기에서는 제거
  function assignNote(map, pieceId, note){
    const next = {};
    for(const [k, arr] of Object.entries(map)) next[k] = arr.filter(n => n !== note);
    next[pieceId] = [...(next[pieceId] || []), note];
    return next;
  }
- [프리셋으로 되돌리기], 학습 중 Esc로 취소

## 7-5. 세기 → 소리·강약 분류
function velToGain(v){ return 0.15 + 0.85 * Math.pow(v / 127, 1.5); }
function dynClass(v, th){ return v <= th.ghostMax ? "ghost" : v >= th.accentMin ? "accent" : "normal"; }
세기 보정 마법사: 약하게 4번 → 보통 4번 → 세게 4번
function calibrateDynamics(soft, normal, hard){
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const s = avg(soft), n = avg(normal), h = avg(hard);
  if(!(s + 8 <= n && n + 8 <= h)) return { ok: false, reason: "세기 차이가 너무 작아요. 더 확실하게 나눠 쳐 주세요" };
  return { ok: true, ghostMax: Math.round((s + n) / 2), accentMin: Math.round((n + h) / 2) };
}

## 7-6. 강약 채점
- 설정 "강약도 채점" (기본 끄기, MIDI 연결 시에만 활성)
- JudgeEngine.hit(pieceId, tMs, { open, velocity, source })에서 노트가 매칭되면
    if(scoreDynamics && source === "midi"){
      const c = dynClass(velocity, dyn);
      if(note.ghost && c !== "ghost") downgrade("고스트는 더 약하게");
      if(note.accent && c !== "accent") downgrade("악센트는 더 세게");
    }
  downgrade: perfect→great→good (good 유지), stats.dynMiss++, 판정 팝업 아래 작은 안내 문구
- 키보드·터치는 강약 채점 대상이 아니다 (source 확인)
- funk-ghost 팁에 "키보드는 타이밍만 채점해요. 전자드럼을 연결하면 세기까지 채점돼요" 추가

## 7-7. 앱 소리 끄기
- 설정 "전자드럼 모듈 소리로 듣기(앱 드럼 소리 끄기)": 모듈 스피커와 앱 소리가 겹치지 않게
  → hitPiece opts.silent === true면 audio.play만 건너뛰고 판정·애니메이션은 유지

## 7-8. selftest 추가
T7.1 parseMidi: [0x99, 38, 100] → noteon ch10 · [0x89, 38, 0] → noteoff · [0x99, 38, 0] → noteoff · [0xB9, 4, 60] → cc · [0x99] → null
T7.2 midiLookup(gm, ignorePedalHihat true): 36 → kick · 46 → hihat open · 42 → hihat · 44 → null · 57 → crash18 · 60 → null
T7.3 assignNote(gm, "snare", 48) → snare에 48 포함, tomHigh에서 48 제거, 원본 map 불변
T7.4 velToGain 0→127 단조 증가 · dynClass(45) ghost, (46) normal, (100) accent ·
     calibrateDynamics([30,35,32,33], [70,72,68,74], [115,120,118,117]) → ghostMax 52, accentMin 94
T7.5 ghost 노트에 velocity 90 (source "midi", scoreDynamics on) → perfect가 great로 강등 / source "key"면 강등 없음
T7.6 MIDI 타격의 evtTs가 Clock.eventToHeard로 들어가는지 코드 검색 결과를 보고서에 첨부

## 수용 기준
- [ ] T7.1~T7.6 PASS
- [ ] 실제 전자드럼 또는 가상 MIDI(Windows loopMIDI + MIDI 패드 앱, macOS IAC 드라이버)로 연결·학습·연주·판정 👀
- [ ] 장치를 뽑았다 다시 꽂으면 목록이 즉시 갱신되고 연주가 이어진다 👀
- [ ] 강약도 채점 ON에서 funk-ghost 고스트를 세게 치면 강등 안내가 뜬다 👀
- [ ] Safari에서 MIDI 버튼 비활성 + 안내 문구, 다른 기능은 정상
멈추고 보고한다.
````

⚠️ **흔한 실패**
- note-on velocity 0을 타격으로 처리하면 한 번 칠 때 두 번 울린다. 많은 전자드럼이 note-off를 velocity 0 note-on으로 보낸다.
- `onmidimessage`를 연결할 때마다 새로 감싸지 않고 리스너를 누적(addEventListener)하면 장치를 다시 꽂을 때마다 중복 타격이 생긴다. 입력마다 핸들러 하나만 대입한다.

---

### Phase 8 — 그루브 확장·에디터·공유

**목표**: 교사가 수업 순서대로 쓸 수 있는 단원형 커리큘럼을 갖추고, 선생님이 만든 그루브를 링크 하나로 학생에게 보낼 수 있게 한다.
**해결**: F32

````markdown
# [Phase 8] 그루브 라이브러리 확장 · 에디터 · 공유 (F32)

## 컨텍스트
CLAUDE.md 규칙. Phase 6의 DSL v2(박자·오픈 하이햇)와 악보 뷰가 있다.
신규 그루브 12종은 docs/UPGRADE_PLAN_v2.md 부록 E에 DSL로 제공된다. 길이·문자·난이도별 동시 타격 제한·적응형 판정창 검증을 이미 통과했으므로 패턴 문자열을 임의로 고치지 않는다.

## 8-1. 데이터 수정
- 기존 설명 수정 (부록 E-3 그대로)
- 기존 12개에 meter: "4/4", unit 추가 → 신규 12개 추가 (부록 E-2 그대로 붙여넣기)

## 8-2. 단원(UNITS)
const UNITS = [
  { id: "U1", nameKo: "드럼과 친해지기",   goal: "악기 위치와 기본 박",           grooves: ["first-beat", "tom-tour", "cymbal-tour", "hihat-eighths", "alt-hands"] },
  { id: "U2", nameKo: "8비트 기본기",       goal: "손발 동시 타격과 킥 변형",      grooves: ["money-beat", "money-var", "half-time", "ballad-sync", "crash-eight"] },
  { id: "U3", nameKo: "하이햇 표현",        goal: "오픈 하이햇·라이드 활용",       grooves: ["open-hat-8", "disco", "ride-splash"] },
  { id: "U4", nameKo: "16비트와 박자 변화", goal: "16분음표·셔플·3/4·6/8",         grooves: ["sixteen-groove", "sixteen-kick", "shuffle", "waltz", "ballad-68"] },
  { id: "U5", nameKo: "필인",               goal: "마디 끝을 채우고 크래쉬로 착지", grooves: ["fill-snare-8", "tom-fill", "fill-16-snare"] },
  { id: "U6", nameKo: "펑크와 마스터",      goal: "고스트 노트와 풀 키트",         grooves: ["ghost-intro", "funk-ghost", "full-kit"] }
];
- 선택 화면 탭: [단원별(기본)] [난이도별] [내 그루브]
- 단원 카드: 이름·목표·진행률 (단원 안에서 게임 A 이상 그루브 수 / 전체)
- 설정 "순서대로 열기" (기본 끄기 — 교사의 자유 선택이 기본): 켜면 앞 그루브 B 이상일 때 다음 그루브가 열린다

## 8-3. 그루브 에디터
- 진입: 선택 화면 [+ 새 그루브], 가이드 패널 [복사해서 편집] (기본 그루브는 직접 수정하지 않고 "내 그루브"로 복사)
- 필드: 이름(30자) · 난이도 · 별(1~5) · ♩(40~220) · 박자(4/4·3/4·6/8) · 한 박 쪼개기(단순 1·2·3·4 / 겹 3·6) · 마디(1~8) · 반복(1~8) · 설명(120자) · 팁(120자)
- 셀 편집 (SequencerUI 편집 모드)
  클릭: . → x → X → g → .   (하이햇 행: . → x → X → o → O → g → .)
  우클릭·길게 누르기: 바로 .
  방향키로 셀 이동, 키 x·X·g·o·. 로 직접 입력 (숫자키 1~0은 계속 소리 미리듣기)
  사용할 악기 선택 칩으로 행 추가·삭제
- 실시간 검증: _normalize 규칙 + 난이도별 동시 타격 제한 → 위반 셀 빨간 테두리 + 이유 한 문장
- 되돌리기/다시 하기: Ctrl+Z / Ctrl+Shift+Z, 50단계 (InputController는 Ctrl 조합을 드럼 입력으로 쓰지 않는다)
- [들어보기] [악보 보기] [저장] — drumbeat.v2.userGrooves (최대 100개), id = "user-" + Date.now().toString(36)
- 사용자 문자열은 textContent로만 출력

## 8-4. 공유
파일
- 내보내기: { "app": "drumbeat", "type": "groove", "v": 2, "groove": { … } } → 드럼비트_그루브_<이름>.json
- 가져오기: 100KB 이하, 허용 필드만 복사(화이트리스트), _normalize 통과 필수, 실패 사유 한 문장
링크
function encodeShare(obj){
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = ""; bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeShare(s){
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64), bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
- [링크 복사]: location.origin + location.pathname + "#g=" + encodeShare(payload). 2,000자를 넘으면 "링크가 너무 길어요. 파일로 공유해 주세요"
- 부팅 시 location.hash가 #g= 로 시작하면 디코드 → 검증 → "공유된 그루브" 미리보기 모달(이름·♩·마디·그리드/악보) → [내 그루브에 저장] [바로 연습] [닫기]
  처리 후 history.replaceState로 해시 제거

## 8-5. 자유 연주 녹음 → 그루브로 변환
function eventsToPattern(events, { bpm, meter, stepsPerBeat, bars }){
  const M = parseMeter(meter), steps = bars * M.beatsPerBar * stepsPerBeat, stepMs = 60000 / bpm / stepsPerBeat;
  const rows = {};
  for(const e of events){
    const s = ((Math.round(e.t / stepMs) % steps) + steps) % steps;
    const row = (rows[e.pieceId] ||= Array(steps).fill("."));
    row[s] = e.open ? "o" : e.gain >= 0.95 ? "X" : e.gain <= 0.4 ? "g" : "x";
  }
  return Object.fromEntries(Object.entries(rows).map(([p, a]) => [p, a.join("")]));
}
- gridLocked 패턴에서만 [그루브로 변환] 활성 → 쪼개기(8분·16분·셋잇단) 선택 → 에디터로 열기

## 8-6. selftest 추가
T8.1 24개 그루브 전부 _normalize 통과·동시 타격 제한 준수·id 중복 없음. UNITS의 모든 id가 GROOVES에 있고, 모든 그루브가 정확히 한 단원에 속함
T8.2 적응형 판정창: 24개 × 속도 {0.7, 1} × mult {1, 1.6}에서 정중앙 → miss (T1.2 확장)
T8.3 셀 순환: 일반 행 . → x → X → g → . / 하이햇 행 . → x → X → o → O → g → .
T8.4 importGroove 거부: 필수 필드 없음 · 길이 불일치 · snare에 o · 150KB. 이름이 "<img src=x onerror=alert(1)>"이면 통과하되 textContent로만 표시(DOM에 img 요소 0개)
T8.5 encodeShare → decodeShare 왕복이 원본과 깊은 비교 일치 (한글 이름 포함)
T8.6 eventsToPattern([{t:0,kick,0.8},{t:250,hihat,0.8},{t:500,snare,1.0},{t:1990,kick,0.8}], { bpm:120, meter:"4/4", stepsPerBeat:4, bars:1 })
     → kick "x" + "."×15 (1990ms는 16번 칸 → 0번 칸으로 접힘), hihat "..x" + "."×13, snare "....X" + "."×11

## 수용 기준
- [ ] T8.1~T8.6 PASS
- [ ] 선택 화면 단원별 탭에 6개 단원·24개 그루브와 진행률이 보인다
- [ ] 에디터로 만든 그루브가 들어보기·악보·게임에서 동작하고 새로고침 후에도 남아 있다
- [ ] 링크 복사 → 새 창에서 열기 → 미리보기 → 저장 👀
- [ ] 녹음 → 그루브 변환 → 에디터가 열린다 👀
멈추고 보고한다.
````

---

### Phase 9 — 학습 기록·통계·오늘의 추천

**목표**: 학생이 "얼마나, 무엇을, 얼마나 좋아졌는지" 보고, 다음에 무엇을 연습할지 앱이 근거와 함께 제안한다.
**해결**: F33

````markdown
# [Phase 9] 학습 기록 · 통계 · 오늘의 추천 (F33)

## 컨텍스트
CLAUDE.md 규칙. Phase 2 Storage v2, Phase 5 템포 달성 기록, Phase 8 UNITS가 있다. 모든 데이터는 기기 안에만 저장한다 (네트워크 전송 없음).

## 9-1. 세션 로그
drumbeat.v2.sessions (최대 1,000개. 넘으면 가장 오래된 200개를 일별 요약으로 접어 drumbeat.v2.meta.summaries에 보관)
{ ts, grooveId, mode: "game" | "follow" | "listen" | "freeplay" | "trainer", speed, bars, roles,
  acc, precision, grade, counts, perPiece, durationSec, source: "key" | "touch" | "midi" | "mixed" }
- listen·freeplay는 durationSec만 의미 있음 (acc 등은 null)
- 기록 시점: 결과 화면 진입, 가이드 정지, 자유 연주 화면 이탈. 10초 미만 세션은 버린다

## 9-2. 집계 순수 함수
function dayKey(ts){ const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function minutesByDay(sessions, days, nowTs){ /* 오늘 포함 최근 days일, 날짜 오름차순 [{ day, minutes }], 기록 없는 날 0 */ }
function streakDays(sessions, nowTs){ /* 오늘 기록이 있으면 오늘부터, 없으면 어제부터 거꾸로 센 연속 일수 */ }
function pieceWeakness(sessions, { lastN = 10, minTotal = 8 } = {}){ /* 최근 N세션 perPiece 합산 → total ≥ minTotal만, 성공률 오름차순 */ }
function isMastered(grooveId, records, trainerRecords){ /* 게임 A 이상 && (템포 달성 ≥ 100% || 100% 속도 따라하기 정확도 ≥ 90%) */ }
function recommendToday({ grooves, units, records, trainerRecords, sessions, nowTs }){
  // 1) 약점 보완: pieceWeakness 1위 악기를 쓰는 미완료 그루브 중 난이도가 가장 낮은 것 — 이유 "킥 성공률 72%를 올려요"
  // 2) 다음 진도: 단원 순서상 첫 미완료 그루브 — 이유 "다음 단계예요"
  // 3) 복습: 완료했지만 마지막 연습이 3일 이상 지난 것 중 가장 오래된 것 — 이유 "잊기 전에 복습해요"
  // 중복은 제거하고, 모자라면 다음 진도 순서로 채워 3개 (그루브가 3개 미만이면 있는 만큼)
}

## 9-3. 화면
- 홈: [내 연습 기록] 버튼 + 하단 "오늘의 추천" 카드 3개 (그루브 이름 · 이유 · [연습])
- 기록 화면
  · 최근 14일 연습 시간 막대 그래프 (인라인 SVG, 오늘 강조, 숫자 라벨 병기)
  · 연속 연습 일수, 이번 주 총 연습 시간
  · 그루브별 최고 기록 · 템포 달성 · 최근 10회 정확도 스파크라인
  · 악기별 성공률 막대 (약한 순) + [이 악기 연습하기] (그 악기를 쓰는 추천 그루브로 이동)
- 색만으로 의미를 전달하지 않는다 (숫자·텍스트 병기)

## 9-4. 백업·복원
- [백업 파일 만들기]: { app: "drumbeat", type: "backup", v: 2, createdAt, data: { settings, records, patterns, userGrooves, sessions, midi } }
- [백업 불러오기]: 항목별 개수 미리보기 → [덮어쓰기] 직전 현재 데이터를 메모리에 보관 → 5분 동안 [되돌리기]
- 항목별 초기화: 기록만 / 패턴만 / 내 그루브만 / 연습 로그만 (브라우저 confirm() 대신 앱 확인 모달)

## 9-5. selftest 추가
T9.1 minutesByDay: 23:59와 다음 날 00:01 세션이 서로 다른 날로 집계, 기록 없는 날 0
T9.2 streakDays: [오늘, 어제, 그제] → 3 · [어제, 그제] → 2 · [그제] → 0
T9.3 pieceWeakness: total < minTotal 악기 제외, 성공률 오름차순
T9.4 recommendToday(가짜 데이터: 킥 약점, U1 전부 완료, 7일 전 완료 그루브 1개) → 3개, 서로 다름, 각 이유 문자열 포함
T9.5 로그 상한: 1,050개 추가 → sessions ≤ 1,000, summaries에 접힌 날짜 존재
T9.6 백업 왕복: 백업 → 전체 초기화 → 복원 → 원본과 깊은 비교 일치 (MemoryBackend)

## 수용 기준
- [ ] T9.1~T9.6 PASS
- [ ] 연습 후 기록 화면의 오늘 막대·연속 일수·스파크라인이 갱신된다 👀
- [ ] 추천 카드 3개가 이유와 함께 보이고 [연습]으로 바로 이동한다
- [ ] 백업 파일을 다른 브라우저에서 복원할 수 있다 👀
멈추고 보고한다.
````

---

### Phase 10 — 접근성·PWA·배포 마무리

**목표**: 키보드만으로도 쓸 수 있고, 학교 와이파이가 끊겨도 열리며, 배포 설정까지 정리된 상태로 마무리한다.
**해결**: F33

````markdown
# [Phase 10] 접근성 · PWA · 배포 마무리 (F33)

## 10-1. 접근성
- 모달: .modal-box에 role="dialog" aria-modal="true" aria-labelledby="(제목 id)"
  열 때 첫 포커스 가능 요소로 포커스, Tab 순환 가두기, 닫을 때 원래 요소로 포커스 복귀
  function trapTab(e){
    if(e.key !== "Tab") return;
    const items = [...e.currentTarget.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if(!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
- 그루브 카드 div → <button class="gcard">, #result-next → <button>
- 이모지·기호만 있는 버튼(⏸ 등)에 aria-label
- #sr-status (aria-live="polite", 시각적으로만 숨김): 카운트다운 시작, 결과 요약, (설정 "음성 안내용 알림" ON일 때) 마디별 정확도
- 캔버스: role="img" aria-label="드럼세트 탑뷰. 숫자키 1부터 0까지 악기를 연주합니다"
- 대비 수정 (배경 #faf9f7 기준 실측 대비비)
  · #boot-detail #a9aeb4 = 2.12:1 → --muted #6b7178 (4.69:1)
  · 금색 텍스트 #e0a82e = 2.03:1 (#home-touch-hint, .nx-cap, 별점) → 새 토큰 --gold-ink #8a6100 (5.27:1). 금색 배경·장식은 기존 --gold 유지
  · 흰 글자 on #c62828 = 5.62:1, #4a3500 on #e0a82e = 5.45:1 → 유지
- viewport의 user-scalable=no 제거. 캔버스는 touch-action:none 유지, 버튼·카드는 touch-action:manipulation
- prefers-reduced-motion 변화를 실시간 감지해 기본값에 반영 (사용자가 직접 바꾼 값이 우선)
- 설정 "큰 라벨": 캔버스 라벨 글자 1.3배

## 10-2. PWA (http(s)에서만)
manifest.webmanifest
{
  "name": "드럼 비트 — 드럼세트 연주와 교육", "short_name": "드럼 비트", "lang": "ko",
  "start_url": "./index.html", "scope": "./", "display": "standalone", "orientation": "any",
  "background_color": "#faf9f7", "theme_color": "#faf9f7",
  "icons": [
    { "src": "assets/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "assets/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "assets/icons/icon-512-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
- 아이콘은 부팅 화면의 SVG 드럼 아이콘을 렌더링해 만든다 (maskable은 안전 영역 80% 안)

sw.js
const CACHE = "drumbeat-2.0.0";                        // APP_VERSION과 반드시 동기화
const SHELL = ["./", "./index.html", "./manifest.webmanifest",
  "./assets/img/kit-topview-1000.webp", "./assets/img/kit-topview-1448.webp"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);
  if(req.mode === "navigate"){                           // 페이지: 네트워크 우선 → 실패 시 캐시 (업데이트 즉시 반영)
    e.respondWith(fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put("./index.html", c)); return res; })
      .catch(() => caches.match("./index.html")));
  }else if(url.origin === location.origin){              // 같은 출처 에셋: 캐시 우선
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if(res.ok){ const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
      return res;
    })));
  }else if(url.hostname === "cdn.jsdelivr.net"){         // VexFlow·Pretendard: 네트워크 우선 → 실패 시 캐시
    e.respondWith(fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); return res; })
      .catch(() => caches.match(req)));
  }
});
등록: if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("./sw.js");
새 SW 감지 시 토스트 "새 버전이 준비됐어요 · 새로고침"

## 10-3. vercel.json
{
  "headers": [
    { "source": "/sw.js", "headers": [ { "key": "Cache-Control", "value": "no-cache" } ] },
    { "source": "/index.html", "headers": [ { "key": "Cache-Control", "value": "no-cache" } ] },
    { "source": "/assets/(.*)", "headers": [ { "key": "Cache-Control", "value": "public, max-age=604800" } ] },
    { "source": "/(.*)", "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "Permissions-Policy", "value": "midi=(self), camera=(), microphone=(), geolocation=()" }
    ] }
  ]
}

## 10-4. 메타·문서
- <meta name="description">, Open Graph (og:title · og:description · og:image 1,200×630)
- README 전면 갱신: 기능 요약(3모드·연습 도구·악보·MIDI·기록), 키 매핑(Shift+1 오픈 하이햇 포함), 전자드럼 연결법, 공유법,
  개발·검증(selftest·debug), 에셋 라이선스 정책, 브라우저 지원표
- CHANGELOG.md: Phase별 변경 사항과 해결한 진단 ID

## 10-5. selftest 추가
T10.1 모든 .modal-box에 role·aria-modal·aria-labelledby가 있고 참조 id가 실재
T10.2 모든 button에 접근 가능한 이름 (텍스트 또는 aria-label)
T10.3 대비 계산 함수로 --ink·--muted·--gold-ink on --bg·#fff 조합이 모두 ≥ 4.5
T10.4 APP_VERSION과 sw.js의 CACHE 버전 문자열 일치 (http(s)에서 sw.js를 fetch해 비교, file://이면 SKIP)

## 수용 기준
- [ ] T10.1~T10.4 PASS
- [ ] 키보드만으로 홈 → 그루브 선택 → 게임 → 결과 → 설정 이동 👀
- [ ] Lighthouse(모바일) 접근성 ≥ 90, 성능 ≥ 85, 권장사항 ≥ 90
- [ ] 배포 주소에서 설치 → 비행기 모드로 실행 → 자유 연주·그루브 배우기(그리드) 동작 👀
- [ ] file://로 열어도 SW 오류 없이 동작
멈추고 보고한다.
````

---

## 5. 최종 QA 체크리스트

Phase 10까지 끝난 뒤 배포 전에 사람이 직접 확인한다. 🧪 표시는 selftest가 이미 검증하지만, 실제 기기에서 한 번 더 본다.

### 5.1 기기·브라우저 매트릭스

| 기기 | 브라우저 | 중점 확인 |
|---|---|---|
| Windows 노트북 | Chrome · Edge | 키보드 연주, 게임 판정, MIDI 연결 |
| macOS | Safari · Chrome | 오디오 지연(자동 보정), 폰트 |
| Chromebook | Chrome | 성능 자동 조정, 키보드 동시 입력 한계 안내 |
| iPad | Safari | 멀티터치, 오디오 복구 배너, MIDI 미지원 안내 |
| Android 폰 | Chrome | 가로 가이드 사이드 패널, 세로 패드, PWA 설치·오프라인 |
| iPhone | Safari | 무음 스위치 상태에서 소리, 세로 패드 |

### 5.2 기능 체크

**A. 판정·타이밍**
- [ ] 따라하기 카운트인 클릭이 박마다 한 번씩만 들린다
- [ ] 메트로놈에 맞춰 치면 debug 평균 delta가 0±25ms (자동 보정 후)
- [ ] 16분음표 정중앙만 치면 MISS 🧪
- [ ] 게임 첫 노트를 살짝 일찍 쳐도 판정된다 🧪
- [ ] 엉뚱한 악기를 치면 "오타"가 뜨고 콤보가 끊긴다 (게임), 결과에 정밀도 표시
- [ ] 탭 전환 → 자동 일시정지 → 이어하기 2박 카운트

**B. 오디오**
- [ ] 10개 악기 동시 타격에도 소리가 깨지지 않는다
- [ ] 오픈 하이햇이 다음 클로즈드 하이햇에 끊긴다
- [ ] 정지 버튼을 누르면 예약된 클릭까지 즉시 멈춘다
- [ ] 공간감 끄기/약하게/보통이 들린다
- [ ] 블루투스 이어폰에서 자동 보정 후 판정이 자연스럽다

**C. 입력**
- [ ] 숫자열·넘패드 1~0, Shift+1 오픈 하이햇
- [ ] 캔버스 멀티터치로 킥+하이햇 동시 타격
- [ ] 벡터·사진 모드 모두 페달을 눌러도 킥
- [ ] 세로 패드 11칸(오픈 포함) 동작
- [ ] 전자드럼 학습·연주·강약 채점, 장치 재연결

**D. 레이아웃·모바일**
- [ ] 844×390 그루브 배우기에서 손가락 연주 가능
- [ ] 390×844에서 라이드가 잘리지 않음
- [ ] 32스텝 그루브를 세로에서 자동 스크롤로 따라감
- [ ] 컴팩트 툴바에서 모든 자유 연주 기능 접근
- [ ] 라벨끼리 겹치지 않음 🧪
- [ ] 홈 히어로가 배경과 자연스럽게 섞임

**E. 교육 기능**
- [ ] 결과 → 다시 하기에서 속도·구간·파트 역할 유지
- [ ] 템포 트레이너가 70%에서 목표 속도까지 올라가고 달성 기록이 남는다
- [ ] 파트 역할 "킥만 내가"에서 나머지를 앱이 연주
- [ ] 악보 뷰 표기가 교재와 일치 (하이햇 G5 x, 스네어 C5, 킥 F4, 셋잇단, 고스트 괄호)
- [ ] 3/4·6/8 메트로놈 강박
- [ ] 단원 6개·그루브 24개, 에디터 제작·링크 공유
- [ ] 오늘의 추천 3개가 이유와 함께 표시

**F. 데이터**
- [ ] v1 사용자 데이터가 업그레이드 후에도 남아 있다
- [ ] 패턴 보관함 이름 변경·삭제·되돌리기·내보내기·가져오기
- [ ] 백업 파일로 다른 브라우저 복원
- [ ] 저장 공간 부족 시 안내 토스트
- [ ] 시크릿 모드에서 저장 불가 안내 후 정상 동작

**G. 성능·배포**
- [ ] Network 404 0건, 첫 화면 전송량(폰트 제외) ≤ 250KB
- [ ] 데스크톱 게임 프레임 p95 ≤ 8ms, 중급 안드로이드 55fps 이상
- [ ] 비행기 모드에서 PWA 실행 (악보는 폴백)
- [ ] file:// 더블클릭 실행 정상
- [ ] 새 버전 배포 시 "새 버전이 준비됐어요" 토스트

**H. 접근성**
- [ ] 키보드만으로 전체 흐름 이동, 모달 포커스 가두기·복귀
- [ ] 텍스트 대비 4.5:1 이상 🧪
- [ ] 모션 줄이기에서 흔들림·파티클 감소
- [ ] 화면 확대(핀치) 가능, 캔버스 연주 중에는 확대되지 않음

---

## 부록 A. 실측 원자료

### A-1. 동작 계측

| 항목 | 조건 | 결과 |
|---|---|---|
| 따라하기 클릭 위상 (F01) | first-beat ♩=70, 속도 100%, 3.5초 기록 | 카운트인 4개 0ms / 메트로놈 5개 −120ms, 정렬한 클릭 간격 120·737·120·737… ms |
| 첫 노트 조기 타격 (F02) | money-beat, 게임 시간 −38ms에 하이햇·킥 입력 | 두 노트 모두 MISS |
| 연타 봇 (F04) | money-beat, 게임 시작부터 100ms마다 10개 악기 전부 입력 | PERFECT 0 · GREAT 44 · GOOD 52 · MISS 0, 최대 콤보 96/96, 정확도 53.8%, 등급 D |
| 루프 꼬리 (F09) | 루프 2,000ms, 이벤트 0·500·1000·1500·2300ms | 루프별 첫 킥 지연(재생 시각 − 예약 시각): 2번째 +210ms, 3번째 +181ms (정상 이벤트는 −90~−120ms로 미리 예약됨) |
| 프레임당 getComputedStyle (F24) | sixteen-groove 게임 중 renderFrame 1회 | 47회 |

### A-2. 히트존 유효 터치 면적 (F14, F15)

2px 격자로 `hitTest()`를 샘플링해, 각 악기 원(반지름 × 1.06 + 4px) 면적 중 실제로 그 악기가 반환된 비율. 1440×900 자유 연주 화면.

| 악기 | 벡터 모드 | 사진 모드(현재 PHOTO_KIT) |
|---|---|---|
| 하이햇 | 100% | 100% |
| 킥 | **58%** | **37%** |
| 스네어 | 96% | 100% |
| 스몰탐 | 88% | 75% |
| 미들탐 | 85% | **43%** |
| 플로어탐 | 81% | 100% |
| 크래쉬 16" | 97% | 99% |
| 크래쉬 18" | 91% | 96% |
| 라이드 | 88% | 96% |
| 스플래쉬 | 100% | 100% |

사진 모드 수치는 어긋난 좌표 기준이다. 면적이 100%여도 원 위치 자체가 헤드와 어긋나 있다 (부록 C).

### A-3. 네트워크·에셋

| 항목 | 결과 |
|---|---|
| 부팅 404 | `assets/sfx/*.wav` 10건, `assets/img/kit-red.png`, `assets/img/kit-black.png`, `favicon.ico` → 13건 |
| `kit-flat.png` | 1,448×1,086, 1,923,508 bytes |
| WebP q80 변환 | 1,448px 86KB · 1,000px 48KB · 760px 31KB |

### A-4. 재현 스크립트 (선택)

개선 전후를 같은 방법으로 비교할 때 쓴다. 로컬 서버(`python -m http.server 8740`)를 켠 상태에서 실행한다.

```js
// scripts/measure-follow-phase.mjs
// 준비: npm i -D playwright && npx playwright install chromium
import { chromium } from "playwright";
const URL = process.env.URL || "http://localhost:8740/";
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(URL);
await page.waitForTimeout(2000);
await page.evaluate(() => App.bootAudio());
const phases = await page.evaluate(async () => {
  const g = App.library.byId("first-beat");
  App.state.set("grooveGuide", { groove: g });
  const clicks = [], orig = App.audio.synth.click.bind(App.audio.synth);
  App.audio.synth.click = (...args) => { clicks.push(args[0]); return orig(...args); };
  App.guide.follow();
  const t0 = App.notes.t0, spb = 60 / (g.bpm * App.guide.speed);
  await new Promise(r => setTimeout(r, 3500));
  App.audio.synth.click = orig; App.guide.stopAll(); App.state.set("home");
  return clicks.map(t => { let ph = ((t - t0) / spb) % 1; if(ph > 0.5) ph -= 1; if(ph < -0.5) ph += 1; return Math.round(ph * spb * 1000); });
});
console.log("따라하기 클릭 위상(ms) — 개선 후에는 전부 0이어야 한다:", phases);
await browser.close();
```

---

## 부록 B. 적응형 판정창

### B-1. 공식

```
good    = min(기본 good × 배율,    0.45 × 간격)
great   = min(기본 great × 배율,   0.30 × 간격, good)
perfect = min(기본 perfect × 배율, max(35ms, 0.20 × 간격), great)

기본값 perfect 60 · great 120 · good 180ms, 배율 = 게임 1.0 / 따라하기 1.6
간격 = 같은 악기의 앞 노트·뒤 노트 중 가까운 쪽까지의 시간(ms, 실제 재생 속도 기준)
```

good 창이 항상 간격의 45%(< 50%)라서 **두 음 사이 정중앙 타격은 어떤 배율에서도 MISS**다. 음이 드문 곳(간격이 긴 곳)에서는 기존 창이 그대로 유지되므로 입문 그루브의 너그러움은 줄지 않는다.

### B-2. 수치표 (ms)

| 음 간격 | 간격 | 현재 게임 P/G/Good | 개선 게임 P/G/Good | 개선 따라하기(×1.6) P/G/Good | 정중앙 오차 | 현재 게임 · 따라하기 | 개선 후 게임 · 따라하기 |
|---|---|---|---|---|---|---|---|
| 4분 킥 교대 (first-beat ♩70) | 1714.3 | 60/120/180 | 60/120/180 | 96/192/288 | 857.1 | MISS · MISS | MISS · MISS |
| 8분 (hihat-eighths ♩76) | 394.7 | 60/120/180 | 60/118.4/177.6 | 78.9/118.4/177.6 | 197.4 | MISS · GOOD | MISS · MISS |
| 8분 (money-beat ♩88) | 340.9 | 60/120/180 | 60/102.3/153.4 | 68.2/102.3/153.4 | 170.5 | GOOD · GREAT | MISS · MISS |
| 8분 (♩96) | 312.5 | 60/120/180 | 60/93.8/140.6 | 62.5/93.8/140.6 | 156.3 | GOOD · GREAT | MISS · MISS |
| 8분 (full-kit ♩108) | 277.8 | 60/120/180 | 55.6/83.3/125 | 55.6/83.3/125 | 138.9 | GOOD · GREAT | MISS · MISS |
| 셋잇단 (shuffle ♩100) | 200 | 60/120/180 | 40/60/90 | 40/60/90 | 100 | GREAT · GREAT | MISS · MISS |
| 16분 (sixteen-groove ♩84) | 178.6 | 60/120/180 | 35.7/53.6/80.4 | 35.7/53.6/80.4 | 89.3 | GREAT · PERFECT | MISS · MISS |
| 16분 (♩96) | 156.3 | 60/120/180 | 35/46.9/70.3 | 35/46.9/70.3 | 78.1 | GREAT · PERFECT | MISS · MISS |

---

## 부록 C. PHOTO_KIT 보정값

### C-1. 측정 방법

- 대상: 저장소의 `assets/img/kit-flat.png` (1,448×1,086). 이미지를 바꾸면 반드시 다시 측정한다.
- 드럼(스네어·탐 3개): 헤드 외곽 원을 OpenCV `HoughCircles`로 검출 (국소 영역, 반지름 범위 제한) → 오버레이로 육안 확인
- 심벌(하이햇·크래쉬 2·라이드·스플래쉬): 중앙 볼트를 작은 반지름 원 검출로 찾고, 외곽 원 검출 결과와 평균
- 킥: 탑뷰에서 헤드가 보이지 않으므로 스플래쉬 위로 드러난 셸 상단을 원으로, 페달과 셸 띠를 사각형 보조 존으로 정의
- 좌표 규칙: x·y = 사진 표시 영역 비율, r = 사진 폭 비율 (기존 PHOTO_KIT와 동일). 허용 오차 ±0.01

### C-2. 값 비교

| 악기 | 현재 x · y · r | 적용값 x · y · r | 보정량 x (적용−현재) | 보정량 y (적용−현재) |
|---|---|---|---|---|
| 하이햇 | 0.092 · 0.553 · 0.084 | 0.092 · 0.555 · 0.084 | 0 | +0.002 |
| 킥 | 0.470 · 0.225 · 0.115 | 0.476 · 0.125 · 0.055 + 보조 존 2개 | +0.006 | **−0.100** |
| 스네어 | 0.273 · 0.713 · 0.115 | 0.282 · 0.602 · 0.091 | +0.009 | **−0.111** |
| 스몰탐 | 0.366 · 0.299 · 0.077 | 0.364 · 0.364 · 0.081 | −0.002 | **+0.065** |
| 미들탐 | 0.573 · 0.307 · 0.077 | 0.580 · 0.355 · 0.079 | +0.007 | **+0.048** |
| 플로어탐 | 0.649 · 0.693 · 0.110 | 0.690 · 0.589 · 0.109 | **+0.041** | **−0.104** |
| 크래쉬 16" | 0.183 · 0.303 · 0.115 | 0.184 · 0.333 · 0.115 | +0.001 | +0.030 |
| 크래쉬 18" | 0.695 · 0.246 · 0.119 | 0.696 · 0.244 · 0.119 | +0.001 | −0.002 |
| 라이드 | 0.858 · 0.437 · 0.119 | 0.857 · 0.436 · 0.117 | −0.001 | −0.001 |
| 스플래쉬 | 0.469 · 0.246 · 0.064 | 0.470 · 0.240 · 0.065 | +0.001 | −0.006 |

보조 존 (x·w = 사진 폭 비율, y·h = 사진 높이 비율)

| 존 | x | y | w | h | z |
|---|---|---|---|---|---|
| 킥 페달 | 0.445 | 0.445 | 0.060 | 0.210 | 4 (최우선) |
| 킥 셸 상단 띠 | 0.345 | 0.078 | 0.255 | 0.080 | 0 (심벌·탐이 우선) |

### C-3. 재측정 스크립트

```python
# scripts/measure_photo_kit.py — pip install opencv-python-headless
import cv2, numpy as np, json
img = cv2.imread("assets/img/kit-flat.png"); H, W = img.shape[:2]
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
# 대략 중심(px)과 반지름 범위: 이미지가 바뀌면 오버레이를 보고 먼저 고친다
approx = {"snare": (410, 650, (110, 160)), "tomHigh": (537, 390, (95, 140)), "tomMid": (790, 390, (95, 140)),
          "tomFloor": (1003, 640, (130, 180)), "crash16": (266, 362, (130, 190)), "crash18": (1008, 268, (120, 190)),
          "ride": (1250, 472, (140, 200)), "hihat": (132, 606, (95, 140)), "splash": (682, 262, (70, 110))}
out = {}
for name, (ax, ay, (rmin, rmax)) in approx.items():
    pad = rmax + 40; x0, y0 = max(0, ax - pad), max(0, ay - pad)
    crop = cv2.GaussianBlur(gray[y0:ay + pad, x0:ax + pad], (7, 7), 1.5)
    for p2 in (60, 50, 40, 32, 26):
        c = cv2.HoughCircles(crop, cv2.HOUGH_GRADIENT, dp=1.0, minDist=20, param1=110, param2=p2, minRadius=rmin, maxRadius=rmax)
        if c is None: continue
        best = min(c[0], key=lambda t: np.hypot(t[0] + x0 - ax, t[1] + y0 - ay))
        if np.hypot(best[0] + x0 - ax, best[1] + y0 - ay) <= 60:
            gx, gy, r = float(best[0] + x0), float(best[1] + y0), float(best[2])
            out[name] = {"x": round(gx / W, 3), "y": round(gy / H, 3), "r": round(r / W, 3)}
            break
print(json.dumps(out, indent=2))
```

---

## 부록 D. 드럼 기보 키

앱은 PAS·Weinberg 계열 드럼 기보 관행을 따른다. 크래쉬 18"와 스플래쉬는 표준 위치가 정해져 있지 않아 앱 범례에서 명시한다.

| 악기 | 오선 위치 | 음이름 | 머리 | 성부(기둥) | 기호 |
|---|---|---|---|---|---|
| 스플래쉬 | 위 덧줄 2 | C6 | x | 위 | — |
| 크래쉬 18" | 위 덧줄 1 위 칸 | B5 | x | 위 | — |
| 크래쉬 16" | 위 덧줄 1 | A5 | x | 위 | — |
| 하이햇 | 5선 위 칸 | G5 | x | 위 | 열림 ○ (VexFlow "ah") |
| 라이드 | 5선 | F5 | x | 위 | — |
| 스몰탐 | 4칸 | E5 | ● | 위 | — |
| 미들탐 | 4선 | D5 | ● | 위 | — |
| 스네어 | 3칸 | C5 | ● | 위 | 악센트 >, 고스트 ( ) |
| 플로어탐 | 2칸 | A4 | ● | 위 | — |
| 킥 | 1칸 | F4 | ● | 아래 | 악센트 > (아래) |

```
        C6  ─x─   스플래쉬
        B5   x    크래쉬 18"
        A5  ─x─   크래쉬 16"
        G5   x    하이햇 (○ = 열림)
━━━━━━━ F5 ━x━━━━ 라이드 ━━━━━━━━━━━━━━  5선
        E5   ●    스몰탐
━━━━━━━ D5 ━●━━━━ 미들탐 ━━━━━━━━━━━━━━  4선
        C5   ●    스네어  (●) = 고스트
━━━━━━━ B4 ━━━━━━━━━━━━━━━━━━━━━━━━━━━  3선
        A4   ●    플로어탐
━━━━━━━ G4 ━━━━━━━━━━━━━━━━━━━━━━━━━━━  2선
        F4   ●    킥 (기둥 아래)
━━━━━━━ E4 ━━━━━━━━━━━━━━━━━━━━━━━━━━━  1선
```

표기 원칙: 손(킥 제외)은 위 성부 기둥 위, 킥은 아래 성부 기둥 아래. 음표 길이는 박 안에서만 만들고(박을 넘는 붙임줄 없음), 빔은 단순 박자 4분음표 단위, 겹박자 점4분음표 단위로 묶는다.

---

## 부록 E. 그루브 커리큘럼

### E-1. 단원 구성

| 단원 | 이름 | 학습 목표 | 그루브 (★ = 신규) |
|---|---|---|---|
| U1 | 드럼과 친해지기 | 악기 위치와 기본 박 | first-beat, ★tom-tour, ★cymbal-tour, hihat-eighths, alt-hands |
| U2 | 8비트 기본기 | 손발 동시 타격과 킥 변형 | money-beat, money-var, ★half-time, ★ballad-sync, crash-eight |
| U3 | 하이햇 표현 | 오픈 하이햇·라이드 활용 | ★open-hat-8, ★disco, ride-splash |
| U4 | 16비트와 박자 변화 | 16분음표·셔플·3/4·6/8 | sixteen-groove, ★sixteen-kick, shuffle, ★waltz, ★ballad-68 |
| U5 | 필인 | 마디 끝을 채우고 크래쉬로 착지 | ★fill-snare-8, tom-fill, ★fill-16-snare |
| U6 | 펑크와 마스터 | 고스트 노트와 풀 키트 | ★ghost-intro, funk-ghost, full-kit |

### E-2. 신규 그루브 12종 (DSL v2)

검증 결과: 24개(기존 12 + 신규 12) 전부 길이·문자·오픈 표시 위치·난이도별 동시 타격 제한(입문 1 / 초급 2 / 중급 2 / 고급 3)을 통과했고, 적응형 판정창에서 정중앙 MISS·0ms PERFECT 조건을 속도 0.7·1.0 × 배율 1.0·1.6 전 조합에서 만족했다. `beatTokens` 악보 변환도 24개 전부 박 합계·온셋 수·길이 표 조건을 통과했다.

```js
/* ---- 신규 그루브 (Phase 8에서 GROOVES 배열 끝에 추가) ---- */
  { id:"tom-tour", nameKo:"탐 투어", unit:"U1", tier:1, star:1, bpm:72, meter:"4/4", stepsPerBeat:1, bars:2, loops:4,
    desc:"스네어(3)→스몰탐(4)→미들탐(5)→플로어탐(6)을 한 박씩! 드럼 위치를 손에 익혀요.",
    tip:"소리가 점점 낮아지는 걸 들으며 3·4·5·6을 차례로 눌러요.",
    pattern:{ snare:"x... x...",
              tomHigh:".x.. .x..",
              tomMid:"..x. ..x.",
              tomFloor:"...x ...x" } },
  { id:"cymbal-tour", nameKo:"심벌 투어", unit:"U1", tier:1, star:1, bpm:72, meter:"4/4", stepsPerBeat:1, bars:2, loops:4,
    desc:"크래쉬16(7)→스플래쉬(0)→크래쉬18(8)→라이드(9), 심벌 네 가지의 위치와 소리를 비교해요.",
    tip:"스플래쉬는 짧게 사라지고 라이드는 오래 울려요. 소리 길이를 비교해 보세요.",
    pattern:{ crash16:"x... x...",
              splash:".x.. .x..",
              crash18:"..x. ..x.",
              ride:"...x ...x" } },
  { id:"half-time", nameKo:"하프타임 비트", unit:"U2", tier:2, star:3, bpm:70, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"스네어가 3박에만 들어가 템포가 절반처럼 느껴지는 묵직한 비트.",
    tip:"하이햇은 그대로 8분음표, 스네어만 3박으로 옮겨요.",
    pattern:{ hihat:"Xxxx Xxxx Xxxx Xxxx",
              kick:"x... .... x... ..x.",
              snare:".... X... .... X..." } },
  { id:"ballad-sync", nameKo:"발라드 당김음 킥", unit:"U2", tier:2, star:3, bpm:68, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"3박을 건너뛰고 3박 뒤(3&)에 킥이 당겨 들어오는 팝 발라드 비트.",
    tip:"'둥- 탁- -둥 탁-' 킥이 반 박 늦게 들어오는 느낌을 입으로 먼저 말해 보세요.",
    pattern:{ hihat:"xxxx xxxx xxxx xxxx",
              kick:"x... .x.. x... .x..",
              snare:"..X. ..X. ..X. ..X." } },
  { id:"open-hat-8", nameKo:"오픈 하이햇 8비트", unit:"U3", tier:2, star:3, bpm:90, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"4박 뒤(4&)에서 하이햇을 열어 '츠-' 하고 뿜어 주는 락 비트.",
    tip:"오픈은 Shift+1(터치: 하이햇 바깥쪽). 다음 박 첫 하이햇이 소리를 닫아 줘요.",
    pattern:{ hihat:"Xxxx xxxo Xxxx xxxo",
              kick:"x... x... x... x...",
              snare:"..X. ..X. ..X. ..X." } },
  { id:"disco", nameKo:"디스코 오픈 하이햇", unit:"U3", tier:3, star:3, bpm:108, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"킥은 매 박 '둥둥둥둥', 하이햇은 뒷박마다 열리는 디스코 비트.",
    tip:"킥(2)은 계속, 오픈 하이햇(Shift+1)은 사이사이! 손발 분리 연습이에요.",
    pattern:{ kick:"x.x. x.x. x.x. x.x.",
              hihat:".o.o .o.o .o.o .o.o",
              snare:"..X. ..X. ..X. ..X." } },
  { id:"sixteen-kick", nameKo:"16비트 킥 변형", unit:"U4", tier:3, star:4, bpm:80, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"8분 하이햇 위에 16분 위치의 킥이 섞이는 그루브. 2박 'a'와 3박 '&'의 킥을 정확히!",
    tip:"'1 e & a'를 소리 내어 세면서 킥 위치를 확인해요. 70%부터 시작하세요.",
    pattern:{ hihat:"x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.x.",
              kick:"x......x..x..... x......x..x..x..",
              snare:"....X.......X... ....X.......X..." } },
  { id:"waltz", nameKo:"3/4 왈츠", unit:"U4", tier:2, star:2, bpm:96, meter:"3/4", stepsPerBeat:2, bars:4, loops:3,
    desc:"하나-둘-셋, 세 박자 춤곡. 첫 박은 킥, 둘째·셋째 박은 스네어.",
    tip:"'쿵-짝-짝'을 입으로 말하면서 쳐 보세요.",
    pattern:{ hihat:"x.x.x. x.x.x. x.x.x. x.x.x.",
              kick:"x..... x..... x..... x.....",
              snare:"..x.x. ..x.x. ..x.x. ..x.x." } },
  { id:"ballad-68", nameKo:"6/8 발라드", unit:"U4", tier:3, star:3, bpm:56, meter:"6/8", stepsPerBeat:3, bars:2, loops:4,
    desc:"한 마디를 8분음표 여섯 개로 세는 6/8 발라드. 넷째 8분음표에 스네어!",
    tip:"메트로놈은 한 마디에 두 번(1과 4)만 울려요. '하나-둘-셋-넷-다섯-여섯'으로 세어요.",
    pattern:{ hihat:"xxxxxx xxxxxx",
              kick:"x..... x....x",
              snare:"...X.. ...X.." } },
  { id:"fill-snare-8", nameKo:"스네어 8분 필인", unit:"U5", tier:3, star:3, bpm:90, meter:"4/4", stepsPerBeat:2, bars:4, loops:3,
    desc:"3마디 반 8비트 뒤, 4마디 3·4박을 스네어 8분음표 4개로 채우고 크래쉬로 착지.",
    tip:"필인 다음 반복의 첫 박은 크래쉬(7)+킥(2)을 함께!",
    pattern:{ crash16:"X... .... .... .... .... .... .... ....",
              hihat:".xxx Xxxx Xxxx Xxxx Xxxx Xxxx Xxxx ....",
              kick:"x... x... x... x... x... x... x... ....",
              snare:"..X. ..X. ..X. ..X. ..X. ..X. ..X. xxxx" } },
  { id:"fill-16-snare", nameKo:"16분 스네어 필인", unit:"U5", tier:4, star:4, bpm:84, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"2마디째 4박을 스네어 16분음표 4개로 채우고 다음 반복 첫 박 크래쉬로 착지.",
    tip:"'1 e & a' 네 음을 고르게. 속도 70%부터 올려 보세요.",
    pattern:{ crash16:"X............... ................",
              hihat:"..x.x.x.x.x.x.x. x.x.x.x.x.x.....",
              kick:"x.......x....... x.......x.......",
              snare:"....X.......X... ....X.......xxxx" } },
  { id:"ghost-intro", nameKo:"고스트 노트 입문", unit:"U6", tier:3, star:4, bpm:80, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"2박 스네어 바로 앞(1박 'a')에 아주 작은 고스트 노트 하나를 넣어요.",
    tip:"키보드는 타이밍만 채점해요. 전자드럼을 연결하면 세기까지 채점돼요.",
    pattern:{ hihat:"x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.x.",
              kick:"x.........x..... x.........x.....",
              snare:"...gX.......X... ...gX.......X..." } },
```

### E-3. 기존 그루브 설명 수정

| id | 필드 | 현재 | 수정 |
|---|---|---|---|
| shuffle | desc | 3연음 위에서 통통 튀는 셔플 필. 블루스의 단짝! | 3연음 위에서 통통 튀는 셔플 그루브. 블루스의 단짝! |
| tom-fill | desc | 3마디 그루브 + 마지막 마디 탐탐 필인(4→5→6) 후 크래쉬로 복귀! | 3마디 반 8비트 + 4마디 3·4박 탐 필인(4→5→6) 후 크래쉬로 복귀! |
| full-kit | tip | 1마디 크래쉬16 → 2마디 스플래쉬+라이드 → 3마디 크래쉬18 → 4마디 탐 필인! | 1마디 크래쉬16 → 2마디 스플래쉬+라이드 → 3마디 크래쉬18 → 4마디 3·4박 탐 필인! |
| first-beat | tip | 오른손은 2번, 왼손은 3번에 올려두면 편해요. | 키보드는 오른손 2번, 왼손 3번이 편해요. (실제 드럼에서 킥은 오른발로 밟아요) |
| funk-ghost | tip | 고스트(연한 칸)는 살짝, 악센트(테두리 칸)는 시원하게 강약 대비! | 고스트(연한 칸)는 살짝, 악센트(테두리 칸)는 시원하게! 키보드는 타이밍만, 전자드럼은 세기까지 채점돼요. |

---

## 부록 F. MIDI 노트 맵

| 앱 악기 | GM 표준 노트 (이름) | Roland TD 계열 흔한 기본값 (예시) |
|---|---|---|
| 킥 | 35 Acoustic Bass Drum, 36 Bass Drum 1 | 36 |
| 스네어 | 38 Acoustic Snare, 40 Electric Snare | 38 헤드, 40 림, 37 크로스스틱 |
| 하이햇 (닫힘) | 42 Closed Hi-Hat | 42 보우, 22 엣지 |
| 하이햇 (열림) | 46 Open Hi-Hat | 46 보우, 26 엣지 |
| 페달 하이햇 | 44 Pedal Hi-Hat → 기본 무시 | 44 → 기본 무시 |
| 스몰탐 | 48 Hi-Mid Tom, 50 High Tom | 48 헤드, 50 림 |
| 미들탐 | 45 Low Tom, 47 Low-Mid Tom | 45 헤드, 47 림 |
| 플로어탐 | 41 Low Floor Tom, 43 High Floor Tom | 43 헤드, 58 림 |
| 크래쉬 16" | 49 Crash Cymbal 1 | 49 보우, 55 엣지 |
| 크래쉬 18" | 57 Crash Cymbal 2 | 57 보우, 52 엣지 |
| 라이드 | 51 Ride Cymbal 1, 59 Ride Cymbal 2, 53 Ride Bell | 51 보우, 59 엣지, 53 벨 |
| 스플래쉬 | 55 Splash Cymbal | 기본 없음 (AUX 패드를 학습으로 지정) |

- GM에서 55는 스플래쉬지만 Roland 계열은 크래쉬1 엣지로 쓰는 경우가 많다. 두 프리셋을 분리한 이유다.
- 모듈마다 노트 설정을 바꿀 수 있으므로 **학습 기능이 최종 기준**이다. 설정 화면의 "최근 수신" 모니터로 실제 번호를 확인한다.
- 가상 테스트: Windows는 loopMIDI + MIDI 패드 앱, macOS는 "오디오 MIDI 설정"의 IAC 드라이버.

---

## 부록 G. selftest 케이스 목록

| Phase | 케이스 | 핵심 검증 |
|---|---|---|
| 0 | T0.1–T0.6 | 그루브 검증, KIT 서명, 키 코드 20개, 노트 수, 루프 길이, 벡터 중심 히트 |
| 0 | K1.1 · K2.1 · K3.1 · K3.2 | 알려진 문제 — 정중앙 판정, 루프 꼬리, 사진 킥, 세로 라이드 (각 Phase에서 PASS 전환) |
| 1 | T1.1–T1.8 | 판정창 불변식, 전 그루브 정중앙 MISS, 판정 봇 4종, 카운트인 계획, 오프셋 추정, 이벤트 시각 변환, 재진입 계획, 박 건너뛰기 |
| 2 | T2.1–T2.8 | 루프 정규화, 녹음 길이, 스케줄 연속성, 퀀타이즈, 패턴 이름, 가져오기 거부, v1→v2 마이그레이션, 다운비트 계산 |
| 3 | T3.1–T3.7 | 사진·벡터 중심 히트, 보조 존, 5개 뷰포트 경계, 라벨 겹침, 탭 템포, 가로 가이드 크기 |
| 4 | T4.1–T4.5 | 프레임당 스타일 계산 0, 홈 그리기 게이팅, 비활성 에셋 미요청, 임펄스 버퍼, 스프라이트 캐시 |
| 5 | T5.1–T5.7 | 구간 자르기, 속도 결정, 루프 연결, 파트 역할 필터, 카운팅, 템포 변경 강박, 박자 파싱 |
| 6 | T6.1–T6.6 | 박자 파싱, DSL v2 검증, 3/4 계산, 악보 토큰(박 합·온셋·길이), 셔플 토큰, VexFlow 렌더(온라인) |
| 7 | T7.1–T7.6 | MIDI 파싱, 노트 조회, 학습 충돌 해소, 세기 분류·보정, 강약 강등, 시각 경로 |
| 8 | T8.1–T8.6 | 24개 그루브·단원 무결성, 정중앙 MISS 확장, 셀 순환, 가져오기 거부·XSS, 공유 왕복, 녹음→패턴 |
| 9 | T9.1–T9.6 | 일별 집계, 연속 일수, 약점 정렬, 오늘의 추천, 로그 상한, 백업 왕복 |
| 10 | T10.1–T10.4 | 모달 ARIA, 버튼 이름, 대비비, SW 버전 동기화 |

---

## 부록 H. 파일 분할 전환 기준

기본은 `index.html` 단일 파일 유지다 (더블클릭 실행, 배포 단순성). 아래 중 하나라도 해당하면 분할을 검토한다.

- `index.html`이 6,000줄을 넘는다
- 에이전트의 부분 수정이 같은 Phase에서 3번 이상 엉뚱한 위치에 적용된다
- selftest 코드가 1,000줄을 넘는다

분할 방식은 **클래식 스크립트**로 한다. `<script type="module">`은 file://에서 막히므로 쓰지 않는다. 클래식 `<script src>`는 file://에서도 동작한다.

```
index.html              ← 마크업 + CSS + 아래 순서의 <script src> 태그
js/00-config.js         ASSETS · KIT · PHOTO_KIT · HIT_EXTRA · LABEL_ANCHORS · CONFIG · GROOVES · UNITS
js/10-pure.js           computeWindows · JudgeEngine · plan* · normalize* · beatTokens · parseMidi 등 순수 함수
js/20-audio.js          AudioEngine · DrumSynth · Clock · Metronome · LoopScheduler · ScheduleQueue
js/30-render.js         KitRenderer · ParticleSystem · NotationView
js/40-modes.js          Recorder · GuideMode · PracticeSession · NoteManager · startGame · Countdown
js/50-ui.js             UIManager · SequencerUI · GrooveSelectUI · Editor · Stats
js/60-io.js             Storage · MidiInput · 공유 · 백업
js/90-boot.js           GameStateManager · InputController · layout · frame · boot
js/99-selftest.js       SelfTest (?selftest=1일 때만 동적으로 추가)
```

분할 시 규칙: 전역 이름 충돌 방지를 위해 파일마다 `/* global */` 목록을 머리에 적고, 로드 순서를 바꾸지 않는다. 분할 커밋은 코드 변경 없이 이동만 한다 (selftest 전부 PASS로 확인).

---

*문서 끝 — 드럼 비트 v2 개선 설계. Phase를 순서대로 진행하고, 매 Phase 끝에서 멈추고 보고받은 뒤 다음으로 넘어간다.*
