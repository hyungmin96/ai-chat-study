# 테스트 케이스

근거: docs/spec.md(승인 2026-11-26), docs/pm/brief.html(확정 시안 C), docs/dev/tdd-candidates.md(사용자 선택: 채택 31, 제외 5).
실행: `node --test --test-force-exit tests/e2e/chat.test.mjs tests/e2e/map.test.mjs tests/e2e/cli.test.mjs tests/e2e/store.test.mjs tests/e2e/round13.test.mjs tests/e2e/round14.test.mjs tests/e2e/round15.test.mjs tests/e2e/round18.test.mjs tests/e2e/round18-review.test.mjs tests/e2e/round18-fold.test.mjs tests/e2e/round18-pane.test.mjs tests/e2e/round43.test.mjs`

seam: 화면은 Playwright `_electron`(`playwright` 라이브러리 + `node:test`), AI는 `CLAUDE_BIN`(가짜 CLI `tests/fixtures/fake-claude.mjs`), 저장소는 `APP_DB`(sqlite3 CLI로 조회). 공용 도우미 `tests/e2e/helpers.mjs`.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T7 | 시안 일치 (후보 17) | C17 | 아래 "눈 케이스 절차" T7 | 화면별 앱·brief.html 확정 시안 C를 1280px·375px로 나란히 캡처 | 화면·요소·배치·문구·색·글꼴·간격 차이 0건(승인된 차이 제외) (필수) | 눈 | 없음(절차: 아래 T7) |
| T8 | 디자인 승인 (후보 18) | C18 | T7 캡처 | 리뷰어가 주요 화면 캡처를 사용자에게 보여 줌 | 사용자 승인 기록 1건 (필수) (가정: spec 방식이 사용자 확인이라 `눈`으로 둠, 다른 해석=제외) | 눈 | 없음(절차: 아래 T8) |
| T9 | screens.md 일치 (후보 19) | C19 | 아래 T9 | 각 화면 요소를 screens.md 표와 하나씩 대조·조작 | 빠진 조건·없는 요소·다른 동작 0건 (필수) | 눈 | 없음(절차: 아래 T9) |

## 테스트가 쓰는 선택자 (/dev는 같은 이름으로 구현)
brief.html의 id·클래스·문구와 React Flow 기본 클래스다.
- 창: 문서 제목 `지식 지도`. 진입점은 package.json `main`(없으면 `index.js`)이며 `electron .`로 뜬다.
- 지도: `#map`(지도 영역), 빈 안내 `#empty`(문구 "첫 질문을 해 보세요", 지도 가운데), 예시 버튼 `#examples button` 3개.
- 노드·선: `.react-flow__node`(텍스트에 제목, 꼬리표 `.tag`에 마지막 문답의 상황), 선택 상태 `.react-flow__node.selected`, 선 `.react-flow__edge`, 빈 곳 `.react-flow__pane`, 확대·이동 `.react-flow__viewport` transform.
- 비교: `#cmpBtn`(문구 `비교`, 2개 선택 때만 enabled), 비교 화면 `#cmp`(문구 `차이점과 이유`), 좌우 `#cmpCols .col` 2개(각 제목·질문·답·상황 문구), 설명 `#cmpDiff`, 설명 실패 시 `#cmpDiff.err`(오류 문구 1줄).
- 지식 패널: `#kp`, 제목 `#kpTitle`, 닫기 `#kpClose`, 문답 `#kpList > li`(각 `.q` 질문, `.a` 답, `.meta`에 날짜(오늘 월·일)와 상황 꼬리표), 첫 문답이 맨 위.
- 채팅: 입력 `#q`(placeholder `무엇이 궁금한가요?`), 보내기 `#send`, 문답 목록 `#log`, AI 답 `#log .ai`, 오류 문구 `#log .err`(실패 1건당 1개), 예전에 물은 것 카드 `#log .old`(문구 `예전에 물은 것` + 노드 제목, 클릭 시 노드 선택·패널 열림).
- 저장 제안 카드: `#log .card`(저장·저장 안 함 뒤 DOM에서 사라짐), 붙일 곳 버튼 `aria-label="붙일 곳"`(표시 문구 `새 주제` / `○○ 아래 새 가지` / `○○에 덧붙임`), 제목 입력 `.ti`, 상황 입력 `.si`, 버튼 `저장`·`저장 안 함`(정확한 이름).

## 가짜 CLI 계약 (tests/fixtures/fake-claude.mjs)
- 앱은 `CLAUDE_BIN`이 있으면 그 경로를, 없으면 `claude`를 하위 프로세스로 실행한다. 프롬프트는 인자나 stdin 어느 쪽이든 된다(가짜 CLI는 둘 다에서 질문 문구를 찾는다).
- 출력은 실제 `claude -p --output-format json`과 같은 봉투 `{"type":"result","is_error":false,"result":"<JSON 문자열>"}`. 안쪽 JSON은 spec 설계의 반환 모양 `{answer, situation, placement:{mode,targetId,title}, relatedIds}`이고 `explanation`(compare용)이 함께 들어 있다. 앱은 필요한 필드만 쓴다.
- 가짜 CLI는 `targetId`·`relatedIds`의 기존 노드 id를 `APP_DB`의 `nodes` 표(`id`, `title` 열)에서 제목으로 찾는다. 그래서 `nodes` 표에 `id`·`title` 열이 있어야 하고, `entries` 표에 `answer` 열이 있어야 한다(T24·T27). 앱이 하위 프로세스에 `APP_DB`·`FAKE_CLI_DIR` 환경을 그대로 넘겨야 한다(`ANTHROPIC_API_KEY`만 뺀다).
- 실패 흉내: 종료코드 비0(T23), stdout `not json`(T29), 필드 누락(T30).

## 눈 케이스 절차 (/review가 그대로 따라 한다)
캡처는 `docs/review/captures/`에 저장한다.
- T7: (1) 시안: brief.html을 브라우저로 열고 `앱 화면` 보기에서 시나리오 S1·S2·S3 진행 중 화면을 1280px·375px 폭으로 캡처 → `docs/review/captures/T7-<화면>-mock-<폭>.png`. (2) 앱: 가짜 CLI 응답(tests/e2e/helpers.mjs의 R1·R2·R3)과 새 `APP_DB`로 앱을 띄워 같은 단계를 같은 창 폭으로 캡처 → `T7-<화면>-app-<폭>.png`. 화면 = `empty`(빈 지도), `card`(답+저장 제안 카드), `map`(노드 2개·선), `kp`(지식 패널), `cmp`(비교 화면), `err`(오류 문구). (3) 쌍마다 화면·요소·배치·문구·색·글꼴·간격 차이를 적고, NN-dev.md의 승인된 차이를 뺀 차이가 0건이면 통과.
- T8: T7의 app 캡처 6장(1280px)을 사용자에게 보여 주고 승인 여부를 묻는다. 답을 `docs/review/design-approval.md`에 날짜와 함께 1건 기록하면 통과.
- T9: `docs/screens.md`의 표 행마다 앱에서 요소를 찾아 동작을 눌러 보고, spec `## 완료 조건`과 표의 조건 칸을 대조한다. 빠진 조건·없는 요소·다른 동작을 목록으로 적고 0건이면 통과. 각 화면 캡처 → `docs/review/captures/T9-<화면>.png`.
- T10: `CLAUDE_BIN`을 지운 셸(`env -u CLAUDE_BIN npm start`, 본인 구독으로 `claude` 로그인 상태)에서 `몬스테라 물은 얼마나 자주 줘요?`를 보내고 시간을 잰다. 60초 안에 답과 붙일 곳·상황 라벨이 채워진 저장 제안 카드가 보이면 통과. 카드가 뜬 화면 캡처 → `docs/review/captures/T10-real-cli.png`, 걸린 초를 리뷰에 적는다.

## 개선 회차 13
근거: docs/analyst/approved.md `## 개선 회차 13`. 테스트 `tests/e2e/round13.test.mjs`는 임시 `APP_DB`와 임시 `--user-data-dir`로만 앱을 연다.
이전 회차의 자동 케이스는 `| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T116 | 비침 표시 없음 | 항목35 | 선으로 이은 두 지식 | 도착 지식의 창 열기 | 자기 문답만, `에서 연결` 0, getTimeline 1건, entries 2·links 1 그대로 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T116 |
| T120 | 창 너비·위치 | 항목37 | 기본·오른쪽 끝·화면 가득 너비 | 칸 1·2개 → 모두 닫기 | 승인 조건의 식대로 너비·x, 높이 그대로, 닫으면 원래 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T120 |
| T123 | Esc 순서 | 항목38 | 칸 2개·하나 크게 | Esc 반복 | 크게 해제 → 마지막 칸 → 남은 칸 → 창 닫기 | 자동 | tests/e2e/round18-pane.test.mjs::T123 |
| T128 | 삭제 복사본 | 항목39 | 선으로 이은 지식 | 삭제·여러 개 삭제, 복사 뒤 체크하고 삭제 | 복사본 안 생김·선만 삭제, 문구 `다른 지식에 복사한 내용도 지우기`, 복사본 삭제 동작 유지 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T128 |

선택자(항목 35~39): `.rel`(`small`, `button`의 제목·`.nm`, `aria-pressed`) `#kpSide` `#kpCloseAll` `#kpCells` `.cell`(`.big`·`.flash`, `h2`, `.ch`, 버튼 `옆 칸 닫기`).

## 제외`로 옮겼고 위 `실행:` 명령은 이 파일만 돌린다(이전 테스트 파일은 `--user-data-dir` 없이 앱을 열어 실행하지 않는다).
- T77: 개선 회차 23 항목 2로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(`#lonely`·바꾸기 단계 삭제 approved.md:398 23-2·:1052 37-1, 이름: 선택 줄과 붙여넣기)
- T83: 삭제: 기능 제거(`연결 없음` 버튼 삭제 approved.md:398 23-2, 5f07320)
- T84: 삭제: 기능 제거(`연결 없음` 버튼 삭제 approved.md:398 23-2, 5f07320)
- T107: 삭제: 기능 제거(`연결 없음` 버튼 삭제 approved.md:398 23-2, 5f07320)

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T32 | 점검용 문답도 저장 | 항목1(회차 36 항목1·2 approved.md:1040-1041로 갱신) | 지식 1개, 가짜 CLI `knowledge:false`(append·new 각 1회, relatedIds=[그 지식]) | 질문 2번 보내기 | `#autoSort` 0개, 노드 3·문답 3, 기존 지식의 문답 1개 그대로, `#log .old`에 `예전에 물은 것`+`몬스테라 물주기`, 오류 0줄 (필수) | 자동 | tests/e2e/round13.test.mjs::T32 |
| T33 | 카드 저장 삭제·질문 제목 | 항목1(회차 37 항목1·3 approved.md:1052,1054로 갱신) | 빈 DB, `knowledge:false`, 제안 제목 `퀴즈 지식` | `퀴즈 하나 내줘 지금 바로` 보내기 | 답 칸에 `.cardBtn`·`.moveBtn`·`.savedAt` 0개, 노드 1·문답 1, 제목 `퀴즈 하나 내줘 지`(질문 앞 10글자) | 자동 | tests/e2e/round13.test.mjs::T33 |
| T35 | 저장 유지 | 항목1 | 빈 DB | `knowledge:true` 답 1회, 필드 없는 답 1회 | 노드 2·문답 2, 두 답 칸 `.err` 0개 (특성) | 자동 | tests/e2e/round13.test.mjs::T35 |
| T36 | 프롬프트의 기존 지식 | 항목2(분류 규칙 단언은 회차 36 항목2 approved.md:1041로 뺌) | 지식 2개(문답 2개·1개) | 질문 보내기 | 지식 줄 `id<TAB>제목` 유지, 기존 질문 3개 모두 포함 (필수) | 자동 | tests/e2e/round13.test.mjs::T36 |
| T37 | 최근 5개 | 항목2 | 문답 2개 지식(먼저 생성), 문답 7개 지식 | 질문 보내기 | 프롬프트의 기존 질문 = 7개 지식의 3~7번과 2개 지식의 1·2번뿐 (가정: 5개 제한은 지식마다, 다른 해석=전체 5개) | 자동 | tests/e2e/round13.test.mjs::T37 |
| T38 | 지식 없음 | 항목2(분류 규칙 단언은 회차 36 항목2 approved.md:1041로 뺌) | 빈 DB | 질문 보내기 | 프롬프트에 `(없음)`, 답 1건 저장 | 자동 | tests/e2e/round13.test.mjs::T38 |
| T39 | 지도 검색 강조 | 항목3(회차 27 항목16 approved.md:559, 회차 42 항목8 approved.md:1124로 갱신) | 지식 3개(하나는 덧붙임 있음), 지도 열림 | `#searchOpen` → `#mapSearch`에 제목·질문·답·덧붙인 문답의 말 + Enter, 없는 말 `바나나`, 빈 값 + Enter | 그 말이 든 노드만 `.hit`, 나머지 불투명도<1, 상자 닫힘. `바나나`는 `맞는 지식이 없어요.`와 직전 강조 유지. 빈 값이면 `.hit`·`.miss` 0개 (필수) (가정: 빈 검색 뒤 남는 흐림은 선택 노드 스포트라이트(app.jsx:1978, 회차 29 항목2)라 검사하지 않음, 다른 해석=모두 불투명도 1) | 자동 | tests/e2e/round13.test.mjs::T39 |
| T40 | Enter | 항목3 | 지식 4개(`김치` 제목 2개), 지도 열림 | `#searchOpen` → `김치` + Enter | 첫 결과 `김치 발효`가 지도 가운데(오차 5px 미만), 지식 창 1개가 열리고 `#kpTitle`=`김치 발효`, 상자는 닫히고 두 노드 `.hit` (가정: 첫 결과=생성 순서가 가장 앞, 다른 해석=다른 정렬) | 자동 | tests/e2e/round13.test.mjs::T40 |

선택자·계약(/implement는 같은 이름으로 구현):
- 자동 분류 `#autoSort`, 답의 저장 버튼 `.cardBtn`, 카드 `.card`, 예전에 물은 것 `#log .old`.
- 지도 검색 `#mapSearch`(지도가 열려 있을 때 지도 위), 강조 클래스 `.react-flow__node.hit`, 흐림은 `.node`부터 `.react-flow`까지의 CSS `opacity` 곱이 1 미만. preload `window.api.search(text)` → 지식 id 배열.
- 지식 창 `#kpQuiz`(button, `aria-pressed`), 문답 `#kpList > li`의 `.q`·`.a`, 문답마다 버튼 이름 정확히 `답 보기`. 숨긴 답은 렌더하지 않거나 `display:none`/`visibility:hidden`.
- 가짜 CLI: 기존 fixture의 `raw`로 `{"type":"result","is_error":false,"result":"답\n<<<META>>>\n{...}"}`를 준다.

## 개선 회차 14
근거: docs/analyst/approved.md `## 개선 회차 14`. 테스트 `tests/e2e/round14.test.mjs`는 임시 `APP_DB`와 임시 `--user-data-dir`로만 앱을 연다. `실행:`은 회귀 확인을 위해 round13·round14를 함께 돌린다.
알려진 문제: T39는 테스트 본문에 직접 단언이 없어 review 린트가 FAIL 처리한다(docs/loop/proxy.md 회차 13). 기존 테스트 파일은 고치지 않는다.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T54 | 점검 뒤 삭제 | 항목4 | 점검 결과가 있는 지식 3개(하나는 채팅 저장, 제목=질문 `채팅 질문`) | 지식 삭제(`window.api.remove`), 채팅 삭제(`removeChat`) | 두 삭제 모두 성공, 남은 지식·문답 1개, 그 노드 `.weak` 유지 (필수) | 자동 | tests/e2e/round14.test.mjs::T54 |
| T55 | grade IPC | 항목4 | 지식 2개 | `window.api.grade`에 없는 id·문자 id·undefined·`maybe`·결과 없음·숫자·SQL 조각 → 올바른 호출 | 잘못된 7건 모두 reject·`.weak` 0개, 올바른 호출 뒤(다시 읽기) 그 노드 `.weak` (가정: 잘못된 값은 오류, 다른 해석=무시) | 자동 | tests/e2e/round14.test.mjs::T55 |
| T58 | 덧붙임·새 가지 제안도 새 노드 | 항목5(회차 36 항목1 approved.md:1040, 회차 37 항목1 :1052로 갱신) | 지식 2개 | append 제안 답, branch 제안 답 | 두 답 칸에 `.savedAt`·`.cardBtn`·`.moveBtn` 0개, 노드 순서·상위 `몬스테라 물주기:없음`·`커피 쓴맛:없음`·`받침 물은요?:없음`·`식은 커피는요?:없음`, 기존 두 지식 문답 합 2개 | 자동 | tests/e2e/round14.test.mjs::T58 |

선택자·계약(/implement는 같은 이름으로 구현):
- 항목 2: 기존 지식 줄 `id<TAB>제목<TAB>상위:<상위 id 또는 없음>`(한 줄 전체 일치), 그 아래 `  - ` 질문 줄은 유지. 회차 13의 mode 규칙 문장(T36)은 글자 그대로 두고 새 문장을 더한다.
- 지식 창 `#kpTree`(button, 문구 `하위 가지 포함`, `aria-pressed`). 목록은 `#kpList` 안, 문답 칸은 `li`이고 바로 아래 `.q`, 묶음 머리 `h2.sub`(글=지식 제목), 복사·이동·분리 묶음은 지금의 `.tools`. 닫힌 답의 버튼 이름 `답 보기`.
- 점검 결과 버튼 `.know`(`알았어`)·`.unsure`(`헷갈려`)는 펼친 답의 문답 `li` 안. 표시 글 `헷갈림`은 그 문답 `.meta` 안. 지도 표시 클래스 `.react-flow__node.weak`(검색의 `.hit`·`.miss`와 함께 붙는다). 누르면 본 창 지도와 지식 창이 다시 켜지 않아도 바뀐다.
- preload `window.api.grade(entryId, result)`: `entryId`는 `getTimeline` 항목의 `id`, `result`는 `'know'|'unsure'`. 없는 id·다른 값은 reject. 새 추가 전용 표는 1개이고 클릭(호출)마다 1행. 지식·문답 삭제는 그 문답의 결과 행도 지워야 한다.
- 저장 위치 글 `.savedAt`(그 답의 `#log .turn` 안, 저장된 답에만). 글은 정확히 `「상위 제목」 아래 새 가지` / `「제목」에 덧붙임` / `새 주제`. 누르면 `focusNode(저장된 지식 id)`.

## 개선 회차 15
근거: docs/analyst/approved.md `## 개선 회차 15`. 테스트 `tests/e2e/round15.test.mjs`는 임시 `APP_DB`와 임시 `--user-data-dir`로만 앱을 연다. `실행:`은 회귀 확인을 위해 round13·round14·round15를 함께 돌린다.
알려진 문제: T39 린트 FAIL(회차 14 절)은 그대로다. 이번 회차 때문에 기대 결과가 바뀌는 기존 케이스는 없다.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T63 | reparent IPC | 항목1 | 뿌리-가지-잎, 남남, 지운 지식 | `window.api.reparent`에 자기·자손·손자·없는 상위·없는 지식·빠진 인자·빈 값·SQL 조각·숫자·지운 지식 → 올바른 호출 2번 | 잘못된 12건 모두 reject·`reparents` 0행·상위 그대로. 올바른 호출(null, 남남) 뒤 상위 `남남`·2행 (필수) (가정: parentId는 `null`만 최상위, `undefined`·빈 값은 오류) | 자동 | tests/e2e/round15.test.mjs::T63 |

선택자·계약(/implement는 같은 이름으로 구현):
- 항목 1: `#nodeMenu` 안 `role="menuitem"` 버튼 `#reparent`(글 `상위 바꾸기`). 누르면 폼 `#reparentForm`: 지금의 `Combo`(버튼 이름 `붙일 지식`, 후보는 `role="option"`, 글=지식 제목, 목록도 폼 안), 버튼 이름 정확히 `바꾸기`·`최상위로`·`취소`. 성공·취소하면 폼이 DOM에서 사라진다.
- preload `window.api.reparent(nodeId, parentId)`: `parentId`는 지식 id 또는 `null`(최상위). 자기·자손·없는(지운) id·`undefined`·그 밖의 값은 reject. 성공 호출마다 기존 `reparents` 표에 1행(새 표·`nodes` 수정 없음). 본 창 지도와 열린 지식 창이 다시 켜지 않아도 바뀌고, 지식 창의 토글 상태는 남는다.
- 가지 선은 지금처럼 `.react-flow__edge[data-id="상위id>하위id"]`.
- 항목 2: META JSON 형식에 `"children"`을 적고 지시문에 `새 지식이 기존 최상위 지식들의 상위 개념이면 그 id를 children에`를 글자 그대로 넣는다. 회차 13·14의 규칙 문장(T36·T47)은 그대로 둔다. new·branch 저장(자동·카드)에서만, 저장 시점에 최상위이고 순환이 안 되는 지식만 옮긴다.
- `.savedAt`: 기존 글 + ` · 「제목」을 아래로 모음`(1개) 또는 ` · 「첫 제목」 등 n개를 아래로 모음`. 옮긴 것이 0개면 기존 글 그대로.
- 항목 3: `#kpUnsure`(button, 글 `헷갈린 것만`, `aria-pressed`)는 점검이 켜졌을 때만 DOM에 있다. 이 버튼에 `know`·`unsure`·`reveal` 클래스를 쓰지 않는다(T52). 안내 글 `헷갈린 문답이 없어요`. 걸러진 문답·머리는 렌더하지 않거나 숨긴다.

## 개선 회차 18

선택자: `.moveBtn` `#pickBar` `#pickMenu` `#titleForm input[name=title]` `#selBar` `#dropDlg` `#askDlg` `#groupBox input[name=text]` `.grp[data-group] i.b` `#groupUndo` `#lonely` `#linkName input` `#nodeMenu` `#copyTo` `#copyForm`(`[aria-label="대상 그룹"]`, `input[name=group]`) `#toast` `.mini circle.dot`. API: `window.api.nameLink(source, target, name)`.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T76 | 선택 삭제 | 항목15 | 뿌리-가운데-잎 | 입력 중 ⌘A, 지도 ⌘A, Esc, 영역 선택 → 삭제 | 입력 중 `#selBar` 0, 3개 선택, `#dropDlg` 체크박스 0·`취소` 초점, 삭제 뒤 잎의 상위=뿌리 | 자동 | tests/e2e/round18.test.mjs::T76 |
| T86 | 복사·붙여넣기 | 항목19 | `원본`(그룹 갑)·하위 `딸림` | `원본` 클릭 → ⌘C → ⌘V → 원본에 덧붙임 | `1개를 붙여넣었어요`, 지식 3개, 사본은 상위·그룹 없음·원래 문답, 덧붙인 뒤에도 사본 문답 불변 | 자동 | tests/e2e/round18.test.mjs::T86 |

선택자(항목 22~27): `#reviewStart` `#reviewChoose`(버튼 `5개`·`10개`·`전부 n개`, 마지막에 고른 값 `aria-pressed`) `#review`(`이어서`·`끝내기`·`닫기`) `.react-flow__node.cur`, 지식 창 `#reviewNext` `#titleRow`.

선택자(항목 28~34, graph-view로 갱신): `.node`(`.lbl`·`.keep`·`.hid`) `.react-flow__handle[data-handleid="r"]` `.react-flow__edge.link`(`.strong`) `#localView`.

## 개선 회차 43
근거: docs/analyst/approved.md `## 개선 회차 43` 항목 1~6과 `결정`. 승인 목업 없음. 실행: `node --test --test-force-exit tests/e2e/round43.test.mjs`(임시 APP_DB·`--user-data-dir`, `CLAUDE_BIN`=`tests/fixtures/fake-claude-slow.mjs`). 임베딩 모델은 `os.tmpdir()/ai-chat-study-e5`에 없으면 테스트가 한 번 내려받고, 임시 폴더의 `models`로 링크한다(앱은 `FAKE_CLI_DIR`이 있으면 원격 모델을 받지 않으므로).

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T130 | 지도 생성 자동 추천 | 항목1 | 지식 2개, 지도 열림 | 빈 곳 우클릭 → `#makeNode` → 제목·답 입력 → ⌘S | `#recCard`에 행 1개(`자바 배열 정렬`), relate 호출 1번·기준이 새 노드 (필수) | 자동 | tests/e2e/round43.test.mjs::T130 |
| T131 | 채팅 생성 자동 추천·지도 닫힘 | 항목1·2, 결정 | 지식 2개, 지도 닫힘 | 질문 1 보내기 → 지도 열기 → 질문 2 보내기 | 지도 닫힘 질문은 relate 0번·지도 열어도 카드 0, 지도 열림 질문은 카드 행 1개, relate `--model haiku`, 채팅 답은 `sonnet` (필수) | 자동 | tests/e2e/round43.test.mjs::T131 |
| T132 | 설정 끄기·값 기억 | 항목1 | 지식 2개, 새 프로필 | `#layoutBtn` → 스위치 `노드 생성 시 연관 추천` 끄기 → 새로고침 → 채팅·지도 생성 → 다시 켜기 → 새로고침 | 기본 켜짐, 새로고침 뒤 꺼짐 유지, 5초간 카드 0·relate 0, 수동 [연관추천]은 동작, 다시 켠 값 유지 (필수) | 자동 | tests/e2e/round43.test.mjs::T132 |
| T133 | 점수 = 0.8·코사인 + 0.2·Jaccard | 항목2, 결정 | 지식 8개(코사인만의 상위 5와 합산 상위 5가 다름) | 기준 노드 [연관추천] | Haiku 입력에 합산 상위 5개 id만, `.score`가 `0.82 (뜻 0.85 · 단어 0.70)` 형식, 단어 = Jaccard(소수 둘째), 뜻 ≈ 코사인(±0.01), 합 = 0.8·뜻+0.2·단어(±0.011) (필수) (가정: 내용 = 문답 질문+답, 임베딩 글 = 지금의 `passage: 제목\n내용`) | 자동 | tests/e2e/round43.test.mjs::T133 |
| T134 | Haiku 순위·표시 | 항목2 | 기준 + 후보 4개 | Haiku가 4개를 돌려줌 | Haiku 순서 앞 3개(`라`·`가`·`다`), `.rel` `관계: 다음 단계 · 흐름` 등, `.why` 근거 | 자동 | tests/e2e/round43.test.mjs::T134 |
| T135 | 진행 바·문구 | 항목3 | relate 6초 지연 | [연관추천] | 계산 중 `[role=progressbar]`·`연관관계 추천 검색중..`·[취소], 행 0. 끝나면 셋 모두 없고 행 1개 (필수) | 자동 | tests/e2e/round43.test.mjs::T135 |
| T136 | 취소 | 항목3 | relate 6초 지연 | [취소] → 7초 대기 → 더블클릭(작은 창 `.fwin` 열림 → 닫음) → [연관추천] | 카드 2초 안 사라짐, CLI pid 3초 안 종료, finished 기록 0, 카드·추천 간선 0, 재요청 전 카드 0·추가 호출 0, 재요청 뒤 행 1개 (필수) | 자동 | tests/e2e/round43.test.mjs::T136 |
| T137 | 새 추천이 이전 추천 교체 | 항목3, 결정 | 느린 기준(8초)·빠른 기준(서로 이음) | 느린 기준 추천 중 빠른 기준 추천(더블클릭마다 열린 `.fwin`은 닫고 진행) | 느린 pid 종료, 카드 1개에 `자바 배열 정렬`, 간선 `rec:빠른>자바` 존재·경로 `d` 있음, 9초 뒤에도 그대로 | 자동 | tests/e2e/round43.test.mjs::T137 |
| T138 | 더블클릭 [연관추천] | 항목4 | 지식 3개 | 노드 더블클릭 → `.fwin` 닫기 → `#mapbar` [연관추천] | 더블클릭 전 버튼 0, 뒤 지도 위 작은 창 `.fwin` 1개(그 노드)·버튼 보임, 누르기 전 카드 0·호출 0, 창을 닫아도 버튼 유지, 누르면 그 노드 기준 행 1개·추천 간선 존재·경로 `d` 있음(세 노드가 같은 높이면 수평 경로라 visible 대신 attached로 판정) (필수) | 자동 | tests/e2e/round43.test.mjs::T138 |
| T139 | 버튼·카드 사라짐 | 항목4, 결정 | 추천 카드 열림 | 지도 빈 곳 클릭 → 다시 더블클릭(`.fwin` 닫음) → 노드 우클릭 삭제 | 빈 곳 클릭: 버튼 사라짐·카드 유지. 삭제: 카드·버튼·추천 간선 0 | 자동 | tests/e2e/round43.test.mjs::T139 |
| T140 | 카드 위치 | 항목5 | 추천 카드 열림 | 창 1600×900으로 넓힘 → 더블클릭 `.fwin`의 `패널로 접기`로 고정 패널 `aside.panel:not(.float)` 열기 → `#pbtn` 접기 → 펴기 → `#pclose` → 더블클릭으로 `.fwin` 연 상태 | 카드는 `#map` 안·오른쪽 끝 32px 안·위 120px 안·`#mapbar`와 안 겹침. 펼침·접힘이면 고정 패널 왼쪽 0~40px. `.fwin`이 열린 상태에서도 카드 유지·지도 우측 상단 (필수) | 자동 | tests/e2e/round43.test.mjs::T140 |
| T141 | 패널 안 칸 제거 | 항목6 | 추천 카드 열림 | `.fwin` 확인 → 고정 패널로 접어 확인 → `#pclose` → 지도에서 새 노드 만들기 → 새 노드 고정 패널·`.fwin` 확인 | 작은 창 `.fwin`과 고정 패널 `aside.panel:not(.float)` 각각 안 `.recs`·`#recRun`·`.recRow`·`#recCard` 0, 글 `연관 추천` 없음 (필수) | 자동 | tests/e2e/round43.test.mjs::T141 |
| T142 | 잇기·깜빡임·마우스 올림 | 항목6 | 후보 `가`(flow)·`나`(vs) | 2번째 행 올림 → 1번째 행 클릭 | 1순위 간선 1개(존재·경로 `d`)·animation 있음, 올리면 `rec:기준>나` 존재, 클릭하면 `연결됨`·links에 기준→가 kind flow, 이은 뒤 1순위는 `나` | 자동 | tests/e2e/round43.test.mjs::T142 |
| T143 | 무시·닫기 | 항목6 | 후보 2개 | `가` [무시] → [닫기] → 재요청 → 새로고침 뒤 재요청(재요청은 더블클릭 → `.fwin` 닫기 → [연관추천]) | 행 `나`만, 닫으면 카드·추천 간선 0, 재요청·새로고침 뒤에도 `나`만 | 자동 | tests/e2e/round43.test.mjs::T143 |
| T144 | 추천 실패 | 항목3 | relate 종료코드 1 | [연관추천] | 카드에 `추천하지 못했어요`, 진행 바 0, 행 0, [닫기]로 사라짐 | 자동 | tests/e2e/round43.test.mjs::T144 |
| T145 | 후보 0건 | 항목2 | 지식 1개 | [연관추천] | `추천할 지식이 없어요`, relate 0번, 행 0 | 자동 | tests/e2e/round43.test.mjs::T145 |
| T146 | 좁은 지도에서 카드 폭 줄임 | 항목7, 결정 | 기본 크기 창, 추천 카드 열림 | `.fwin` `패널로 접기`로 고정 패널 펼침(전제: `#map` 폭 < 308, 실측 232) | `#recCard` 전체가 `#map` 안, 오른쪽 여백 0~32px·위 120px 안, 왼쪽 여백 ≥ 오른쪽 여백, 폭 = min(280, 지도 폭 − 2×오른쪽 여백) ±1이고 280 미만, 결과 행 1개 유지 (필수) (가정: 좌우 여백은 같은 값(지금 right 14px), 다른 해석=좌우 여백이 다름) | 자동 | tests/e2e/round43.test.mjs::T146 |
| T147 | 넓은 창 280 유지·창 크기 변화 따라감 | 항목7, 결정 | T146과 같은 좁은 상태 | 메인 창을 1600×900으로 넓힘(새로고침 없음) | 넓히기 전 폭 280 미만, 넓힌 뒤 폭 280 ±1, 두 상태 모두 T146의 위치·폭 조건 만족 | 자동 | tests/e2e/round43.test.mjs::T147 |
| T148 | 패널 접기·펴기 따라감 | 항목7, 결정 | T146과 같은 좁은 상태 | `#pbtn` 접기 → `#pbtn` 펴기 | 접으면 지도 폭이 넓어지고 카드 폭도 늘어남, 다시 펴면 처음 폭 ±1, 세 상태 모두 T146의 위치·폭 조건 만족 | 자동 | tests/e2e/round43.test.mjs::T148 |

선택자·계약(회차 43, /create implement는 같은 이름으로 구현):
- 카드 `#recCard`(`#map` 안, 한 번에 하나). 행 `.recRow`(`.name` 제목, `.score` `합 (뜻 c · 단어 j)` 소수 둘째, `.rel` `관계: 이름 · 종류`, `.why`, 이으면 `.doneMsg` `연결됨`), 버튼 이름 정확히 `무시`·`닫기`·`취소`. 계산 중 `[role=progressbar]`와 글 `연관관계 추천 검색중..`. 실패 글 `추천하지 못했어요` 포함, 0건 글 `추천할 지식이 없어요`.
- 지도 도구줄 `#mapbar` 안 버튼 이름 정확히 `연관추천`(마지막으로 더블클릭한 노드 대상).
- 노드 더블클릭은 지도 위 작은 창 `.fwin`(안에 `aside.panel.float`, 버튼 `패널로 접기`·`창 닫기`)을 연다(개선 41-2 유지, 사용자 확정). 작은 창이 클릭을 가로채면 `창 닫기`로 닫고 조작한다. 고정 패널은 `aside.panel:not(.float)`(`#pbtn` 접기·`#pclose` 닫기)이고 `.fwin`의 `패널로 접기`로 연다.
- 카드 폭(항목 7): `#recCard` 폭 = min(280px, `#map` 폭 − 좌우 여백), 지도 폭이 바뀌면(패널 펼침·접힘, 창 크기 변경) 새로고침 없이 따라간다. 위치(우측 상단 right·top)는 그대로. T146~T148은 도구줄 겹침은 보지 않는다(T140 몫).
- 추천 간선 판정은 보임(visible) 대신 DOM 존재와 `.react-flow__edge-path`의 `d` 값으로 한다(수평 경로는 높이 0).
- 설정 스위치: `#layoutBtn`을 누르면 보이는 `role="switch"`, 접근 이름 `노드 생성 시 연관 추천`(가정: 위치는 지도 `간격·글자 설정` 패널, 다른 해석=별도 설정 화면).
- 추천 간선 `.react-flow__edge.rec[data-id="rec:기준id>후보id"]`.
- relate 호출 프롬프트에 `picks`가 그대로 있어야 한다(가짜 CLI가 이 글로 relate 호출을 가린다). 모델 인자 `--model haiku`.
- fixture `tests/fixtures/fake-claude-slow.mjs`: 응답 항목의 `delay`(ms)만큼 기다린 뒤 기존 fake-claude.mjs로 넘긴다. 시작·끝을 `FAKE_CLI_DIR/started.jsonl`·`finished.jsonl`에 `{pid, match}`로 남긴다.

## 제외
- T109: 개선 회차 28 항목 3으로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(주변만 보기는 보이는 선 기준 approved.md:987, 가지 선 미표시 :932 → 갑뿌리·갑중간을 선으로 이음)
- T79: 삭제: 기능 제거(지도의 그룹 만들기·넣기·테두리 끌기 삭제 approved.md:551 27-13)
- T59: 삭제: 기능 제거(위치 글 삭제 approved.md:1052 37-1)
- T110: 개선 회차 21 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(올리기에는 선택 효과 없음 approved.md:973 35-42·:1018, 평소 0.4(app.css:460), 클릭·더블클릭(작은 창 .fwin, :504 27-6)에서 진하게)
- T112: 개선 회차 21 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(연관선 회색 approved.md:1069 38-8, 연결점 #4da3ff :473, `.grp` 삭제 :551 27-13, 노드는 그룹 색 :526 27-2)
- T49: 삭제: 기능 제거(`하위 가지 포함` 삭제, ce31189(app.jsx 0건))
- T57: 삭제: 기능 제거(위치 글 삭제 approved.md:1052 37-1)
- T64: 삭제: 기능 제거(children 처리 삭제 approved.md:1040-1041 36-1·36-2)
- T65: 삭제: 기능 제거(children 처리 삭제 approved.md:1040-1041)
- T66: 삭제: 기능 제거(children 처리 삭제 approved.md:1040-1041)
- T67: 삭제: 기능 제거(children 처리 삭제 approved.md:1040-1041)
- T68: 삭제: 기능 제거(children·저장 카드 삭제 approved.md:1040·1052)
- T73: 삭제: 기능 제거(저장 위치 바꾸기 삭제 approved.md:1052 37-1, cbc832f relocate IPC 삭제)
- T74: 삭제: 기능 제거(저장 위치 바꾸기 삭제 approved.md:1052 37-1, cbc832f relocate IPC 삭제)
- T78: 삭제: 기능 제거(지도의 `그룹으로 묶기` 삭제 approved.md:551 27-13)
- T85: 삭제: 기능 제거("그룹에 복사" 메뉴 제거 659d01a(승인 여부 커밋에 미확인), 지도 그룹 우클릭 삭제 approved.md:551 27-13)
- T100: 삭제: 기능 제거(낮은 배율 노드 숨김 `data-lod` 삭제 approved.md:525 27-1, `.grp` 삭제 :551 27-13, 75→60% 제목 흐림 삭제 :618 28-9)
- T101: 개선 회차 19 항목 7로 대체(관계 문구를 `연관`으로 바꿈, 대체 케이스 없음) → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(그림자 대신 밝은 빨강 점선 테두리 approved.md:503·527 27-4, outline dotted rgb(255,107,107))
- T102: 삭제: 기능 제거(낮은 배율 노드 숨김 삭제 approved.md:525 27-1, 연결 수별 주황 색 삭제 :526 27-2)
- T106: 개선 회차 19 항목 7로 대체(관계 문구를 `연관`으로 바꿈, 대체 케이스 없음) → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(그대로 통과)
- T113: 개선 회차 19 항목 7로 대체(관계 문구를 `연관`으로 바꿈, 대체 케이스 없음) → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(문구 `연관 바꾸기`·`연관 없이 두기` approved.md:302 19-7, 가지 선 단언 삭제 :932 35-1, 70% 확대 단계 삭제(노드 숨김 삭제 :525 27-1))
- T114: 개선 회차 19 항목 7로 대체(관계 문구를 `연관`으로 바꿈, 대체 케이스 없음) → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(문구 `연관 없이 두기` approved.md:302 19-7, 70% 확대 단계 삭제 :525 27-1)
- T44: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T60: 삭제: 대체 케이스 T113으로 옮김(상위 바꾸기는 남음 app.jsx:3163)
- T61: 삭제: 대체 케이스 T114로 옮김(상위 바꾸기는 남음 app.jsx:3163)
- T62: 삭제: 기능 제거(`하위 가지 포함` 삭제, ce31189(app.jsx 0건), 대체 T115)
- T17: 삭제: 기능 제거(비교(#cmpBtn) 삭제, 2d35819·docs/tester/approved.md)
- T23: 삭제: 기능 제거(비교(#cmpBtn) 삭제, 2d35819·docs/tester/approved.md)
- T3: 삭제: 기능 제거(비교(#cmpBtn) 삭제, 2d35819·docs/tester/approved.md)
- T10: 개선 회차 7 항목 6로 대체
- T14: 삭제: 기능 제거(덧붙임 없음 approved.md:1040 36-1)
- T2: 삭제: 기능 제거(저장 카드 삭제 approved.md:1052 37-1, 노드에 상황 꼬리표 없음 app.jsx:744)
- T5: 개선 회차 6 항목 2로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(저장 카드 단계·상황 단언 삭제(approved.md:1052), 질문 줄 단언 삭제(approved.md:943))
- T12: 개선 회차 6 항목 2로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(저장 클릭 단계·상황 단언 삭제(approved.md:1052·1053))
- T18: 개선 회차 6 항목 10로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(-p·stream-json 인자(ai.js:31))
- 후보 8: 지식 패널 편집·삭제 버튼 0개 + sqlite3 delete 거부(C8)
- 후보 22: AI 호출 실패(exit 1) 시 채팅 오류 1줄·카드 없음·다시 보내기 가능(C2·C12)
- 후보 25: 관련 지식 없음(relatedIds=[]) 때 "예전에 물은 것" 카드 0개(C9)
- 후보 32: `CLAUDE_BIN=/nonexistent` 때 오류 1줄·창 유지(C12)
- 후보 36: `APP_DB`가 디렉터리일 때 오류 1줄·디렉터리 변화 없음(C7)
- T6: 개선 회차 8 항목 5로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(새 가지·선·비교 단계 삭제(approved.md:1040, 2d35819))
- T13: 삭제: 기능 제거(가지·덧붙임 저장 없음 approved.md:1040 36-1)
- T15: 개선 회차 8 항목 5로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(자동 저장으로 2번 질문)
- T19: 개선 회차 8 항목 10로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(시드 3개)
- T21: 삭제: 기능 제거(저장 안 함 버튼 삭제 approved.md:1052 37-1)
- T22: 삭제: 기능 제거(저장 버튼 삭제 approved.md:1052 37-1)
- T25: 삭제: 기능 제거(덧붙임 없음 approved.md:1040 36-1)
- T26: 삭제: 기능 제거(AI 저장 위치 제안(placement)과 그 검증 삭제 approved.md:1040-1041 36-1·36-2, 앱은 app.jsx:2108에서 항상 새 지식으로 저장)
- T27: 개선 회차 8 항목 5로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(META 형식)
- T31: 삭제: 기능 제거(AI 저장 위치 제안(placement)과 그 검증 삭제 approved.md:1040-1041 36-1·36-2, 앱은 app.jsx:2108에서 항상 새 지식으로 저장)
- T1: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(지도 열기 뒤 빈 안내)
- T4: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(첫 화면은 채팅, 지도는 #mapToggle(docs/tester/approved.md:15))
- T11: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(답 형식 META)
- T16: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(예전에 물은 것→지식 창)
- T20: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(그대로)
- T24: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(api.save로 시드)
- T28: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(지도 열기 뒤 50개)
- T29: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(.err 1줄)
- T30: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다) → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(META 빈 객체)
- 후보 37: `knowledge`가 boolean이 아닐 때(문자열 "false" 등) 저장 여부
- 후보 38: 지도 검색의 영문 대소문자 무시
- 후보 39: 한글 조합 중 Enter는 지식 창을 열지 않음
- 후보 40: 검색 중 지식이 저장·삭제돼도 강조 갱신
- 후보 41: 점검 중 문답이 덧붙어 지식 창이 새로고침될 때 점검 상태
- 후보 42: 실제 AI가 `knowledge`·`branch` 지시를 따르는지(실제 AI 호출 필요)
- 후보 43: 지난 대화를 다시 열었을 때의 `.savedAt`(실제 저장 위치를 대화 파일에 남겨야 함)
- 후보 44: 저장 뒤 지식 제목을 바꾸거나 문답을 옮겼을 때 `.savedAt` 글·이동 대상 갱신
- 후보 45: 선으로 비친 문답에서 누른 점검 결과의 표시 위치
- 후보 46: 복사한 문답에 점검 결과가 따라가는지
- 후보 47: 하위 가지 포함 상태에서 지식이 덧붙어 창이 새로고침될 때의 상태
- 후보 48: 실제 AI가 형제 가지 규칙을 따르는지(실제 AI 호출 필요)
- 후보 49: 지난 대화를 다시 연 카드의 `children` 이동(대화 파일에 `children`을 남겨야 함)
- 후보 50: 모은 지식이 저장 뒤 삭제·이동됐을 때 `.savedAt`의 `아래로 모음` 글 갱신
- 후보 51: 끌어 옮긴 위치가 있는 지식의 상위를 바꿨을 때 노드 위치
- 후보 52: 선으로 비친 문답이 `헷갈린 것만`에 포함되는지
- 후보 53: 걸러 보는 중 지식이 덧붙어 창이 새로고침될 때의 목록
- 후보 54: 실제 AI가 `children` 지시를 따르는지(실제 AI 호출 필요)
- T43: map-tree-edges(가벼운 모드, 2026-11-28)로 제외: 지식 창의 `점검` 버튼 삭제
- T103: graph-view(가벼운 모드, 2026-11-28)로 제외: 접힌 상자 삭제
- T104: graph-view(가벼운 모드, 2026-11-28)로 제외: 접힌 상자 삭제
- T108: graph-view(가벼운 모드, 2026-11-28)로 제외: 덩어리 접힘 삭제
- T111: graph-view(가벼운 모드, 2026-11-28)로 제외: 합친 연관선 삭제
- T117: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(이름 없는 선은 목록에서 뺌 approved.md:376 22-1 → STAR의 셋 선에 이름 `예시`, 이름 없는 선 하나 추가)
- T119: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(이름 없는 선 제외 approved.md:376 22-1 → 먼 선에 이름)
- T121: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(STAR 선 이름 approved.md:376 22-1)
- T122: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(STAR 선 이름 approved.md:376 22-1)
- T124: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(지도 더블클릭은 패널 approved.md:504 27-6 → 지식 창 내용 바꾸기는 openNode(검색 경로 app.jsx:2137), 선 이름 :376 22-1)
- T125: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(`api.review` 삭제 approved.md:562 27-19 → 점검 단계·`#kpUnsure` 단언 삭제, 선 이름 :376 22-1)
- T126: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(`relocate`(합치기) 삭제 approved.md:1052 37-1·cbc832f → 합치기 단계 삭제, 여러 개 삭제로 닫힘 확인)
- T127: 개선 회차 22 항목 1로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(이름 없는 선 제외 approved.md:376 22-1 → 선에 이름)
- T69: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T45: 개선 회차 27 항목 6로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(지식 창 단언 삭제(approved.md:504 27-6), 채팅 단언만)
- T46: 개선 회차 27 항목 6로 대체 → 2026-12-04 tdd 복구: 현재 동작으로 고쳐 다시 돌림(지식 창 단언 삭제(approved.md:504 27-6), 채팅 단언만)
- T50: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T51: 삭제: 기능 제거(`하위 가지 포함` 삭제, ce31189(app.jsx 0건))
- T52: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T53: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T56: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T70: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T71: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T72: 삭제: 기능 제거(점검 창 삭제, approved.md:517 27-19·d4bb37a)
- T97: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T115: 개선 회차 27 항목 6로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(더블클릭은 패널이라 검색으로 지식 창을 엶 approved.md:504 27-6, 문구 19-7 :302)
- T118: 개선 회차 27 항목 19로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(`api.review` 점검 창 삭제 approved.md:562 27-19 → 점검 단계·단언 삭제)
- T41: 개선 회차 27 항목 16로 대체
- T42: 삭제: 기능 제거(search(text) IPC 대체 approved.md:514 27-16·:1124 42-8)
- T80: 삭제: 기능 제거(지도 그룹 넣기 삭제 approved.md:551 27-13, `상위를 끌어도 하위는 남음`은 끌면 연결 2단계가 따라옴으로 대체 :561 27-18. 3회 실행 모두 하위 x -165 ≠ -171)
- T89: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T90: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T91: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T92: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T93: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T94: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T95: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T96: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T98: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T99: 삭제: 기능 제거(`#reviewStart`·복습 화면 삭제 approved.md:517·562 27-19, round18-review.test.mjs 파일 삭제)
- T105: 개선 회차 27 항목 19로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(`#reviewStart` 복습 단계 삭제 approved.md:562 27-19, 검색 배율 유지만)
- T88: 개선 회차 32 항목 10로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(그대로 통과)
- T87: 개선 회차 32 항목 15로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(점 크기는 보이는 선 수로만 approved.md:981 35-50, 가지 선 미표시 :932 35-1 → 세 점 같은 크기)
- T81: 개선 회차 35 항목 7로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(선 종류 선택 `#linkType` rel 단계 추가 approved.md:938 35-7)
- T82: 개선 회차 35 항목 7로 대체 → 2026-12-05 tdd 복구: 현재 동작으로 고쳐 다시 돌림(선 종류 선택 추가, 이미 이어진 두 점 거절 단계 삭제(새 선으로 대체 app.jsx:2725-2747) approved.md:938 35-7)
- 후보 1: 취소해도 이미 계산한 임베딩이 저장되는지(항목3, recall.json 내부 형식이라 화면 경로로 확인 불가)
- T34: 삭제: 기능 제거(AI 분류 지시 삭제 approved.md:1041 36-2)
- T47: 삭제: 기능 제거(AI 분류 지시 삭제 approved.md:1041 36-2)
- T48: 삭제: 기능 제거(AI 분류 지시 삭제 approved.md:1041 36-2)
- T75: 삭제: 기능 제거(`바꾸기` 삭제 approved.md:1052 37-1, cbc832f에서 relocate IPC 삭제)
