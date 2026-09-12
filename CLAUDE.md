# CLAUDE.md — 드럼 비트(Drumset_Edu) 작업 규칙

## 0. 프로젝트 한 줄

숫자키 1~0·터치·전자드럼 MIDI로 연주하며 드럼을 배우는 웹앱입니다. 빌드 없이 실행되고 `file://`에서도 핵심 기능이 동작해야 합니다.

## 1. 절대 보존

1. `KIT` 10개 악기의 `keyLabel`, `codes`, `x`, `y`, `r`, `color`, `z` 값과 1~0 키 매핑을 바꾸지 않습니다. 레이아웃·겹침은 `layout()`, `LABEL_ANCHORS`, `HIT_EXTRA`로 해결합니다.
2. 키보드·터치·패드·MIDI의 모든 연주 입력은 `hitPiece()`를 통과합니다.
3. 소리 예약은 `AudioContext.currentTime`, 표시와 판정은 `Clock.heardNow()`를 사용합니다. `setTimeout`/`setInterval`은 스케줄러 tick과 UI 연출에만 사용합니다.
4. 에셋이 없어도 벡터 드럼과 합성음으로 전체 앱이 동작합니다. 외부 폰트와 VexFlow는 지연 로드하고 실패 시 폴백합니다.
5. `file://` 실행을 보존합니다. ES module과 fetch 필수 구조를 사용하지 않습니다. Service Worker와 Web MIDI는 기능 감지 후 HTTP(S)에서만 사용합니다.
6. 데이터 단일 소스는 `CONFIG`, `KIT`, `PHOTO_KIT`, `GROOVES`, `HIT_EXTRA`, `LABEL_ANCHORS`, `DRUM_NOTATION`, `MIDI_PRESETS`입니다. 새 수치는 `CONFIG`에 이름을 붙입니다.
7. 판정·스케줄·변환 계산은 DOM과 오디오에 의존하지 않는 순수 함수로 작성하고 selftest를 함께 추가합니다.

## 2. 코드 규칙

- 클래식 스크립트 로드 순서를 유지하고 각 파일 머리에 전역 의존성을 적습니다.
- 사용자 입력·가져온 JSON·공유 링크 문자열은 `textContent`로만 출력합니다. `innerHTML`에는 코드 상수만 사용합니다.
- localStorage는 `Storage` 래퍼를 거치며 `drumbeat.v2.*` 키를 씁니다. v1 키는 마이그레이션 원본으로 읽기만 합니다.
- UI 문구는 한국어 해요체를 사용합니다. 오류는 원인과 해결을 한 문장으로 설명합니다.
- 새 설정은 설정 UI, 기본값, 마이그레이션 기본값에 함께 추가합니다.
- 렌더 루프에서 `getComputedStyle`, DOM 조회, 배열 재생성을 하지 않습니다.

## 3. 완료 조건

1. `index.html?selftest=1`에서 SKIP이 아닌 모든 케이스가 PASS입니다.
2. 일반 모드 콘솔 오류가 없습니다(의도된 폴백 안내 제외).
3. 1440×900, 1366×768, 1024×768, 844×390, 390×844에서 핵심 화면을 확인합니다.
4. `KIT_SIGNATURE`와 키 매핑이 유지됩니다.
