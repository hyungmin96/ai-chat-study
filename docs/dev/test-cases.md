# 테스트 케이스

근거: docs/spec.md(승인 2026-11-26), docs/pm/brief.html(확정 시안 C), docs/dev/tdd-candidates.md(사용자 선택: 채택 31, 제외 5).
실행: `node --test --test-force-exit tests/e2e/chat.test.mjs tests/e2e/map.test.mjs tests/e2e/cli.test.mjs tests/e2e/store.test.mjs tests/e2e/round13.test.mjs tests/e2e/round14.test.mjs tests/e2e/round15.test.mjs tests/e2e/round18.test.mjs tests/e2e/round18-review.test.mjs tests/e2e/round18-fold.test.mjs tests/e2e/round18-pane.test.mjs tests/e2e/round43.test.mjs tests/e2e/round48.test.mjs`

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

## 개선 회차 48
근거: docs/improve/approved.md `## 개선 회차 48` 항목 1~3(항목 4는 메인이 하는 폴더 삭제라 대상 아님). 승인 목업 docs/pm/mockup-48.html. 실행: `node --test --test-force-exit tests/e2e/round48.test.mjs`. 기존 케이스 갱신 0건: `grep -n -i 'adopt|index.md|ai-chat-study|vault' docs/dev/test-cases.md tests/e2e/*.mjs`에 옛 경로·adopt·index.md 생성에 기대는 케이스가 없음. 인터페이스(CLI·MCP·API) 추가가 없어 인터페이스 오류 케이스는 없음.
2바퀴(항목 5~8): 근거 approved.md 항목 5~8, 승인 목업 docs/pm/mockup-48-2.html(항목 5~7), base-data-sync `docs/spec.md:20`(주제 페이지 `wiki/{업무|기술|자료}/{주제}.md`)·`:26`(`wiki/`에는 `index.md`·`daily/*.md`·주제 페이지 md만)·`:68`(git 허용 목록 `index.md`·`daily/*.md`·`성향|업무|기술|자료/*.md` 한 단계). 항목 5~7은 화면만 바뀌어 케이스 0개(아래 `## 제외`), 항목 7의 저장 불변만 T165(특성)로 둔다. 항목 8로 T149·T150·T151·T154 기대를 같은 T번호로 고침(`(회차 48 갱신)`). AI 호출은 가짜 CLI(`FAKE_CLI_DIR`)로만 확인한다.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T149 | 기본 저장 위치 | 항목1·8 (회차 48 갱신) | 기본 경로 실행(아래 `격리`), `<tmp>/Documents` 없음, 안전 확인 통과 | 앱 실행 → `window.api.save({mode:'new', targetId:null, title:'몬스테라 물주기', question:Q1, answer:A1, situation:'실내'})`(`folder` 없음) → 파일이 생길 때까지 최대 5초 기다림 | wiki 아래 .md는 `자료/몬스테라 물주기.md` 1개뿐이고 `id: <save 반환 id>` 줄과 A1을 담음, wiki 최상위에 .md 없음, `listMap()`의 그 노드 label `자료`, `<tmp>/user/knowledge.db` 있음, `<tmp>/Documents/ai-chat-study` 없음, `<ROOT>/knowledge`의 파일 목록·mtime이 실행 전후 같음(없었으면 계속 없음) (필수) | 자동 | tests/e2e/round48.test.mjs::T149 |
| T150 | 네 폴더 밖 기존 지식 분류 | 항목1·8 (회차 48 갱신) | 기본 경로 실행, `wiki/connection pool.md`=`# connection pool\n\n커넥션을 미리 만들어 두고 재사용한다.\n최대 개수를 넘으면 기다린다.\n`, `wiki/네트워크/HSM 방화벽 신청.md`=`# HSM 방화벽 신청\n\n신청서에 IP와 포트를 적는다.\n`, `wiki/업무/배포 절차.md`=`# 배포 절차\n\n점검 공지 후 배포한다.\n`, 가짜 CLI 응답 `[{match:'[주제 폴더 분류]', result:{items:[{path:'connection pool.md', folder:'기술'}, {path:'네트워크/HSM 방화벽 신청.md', folder:'업무'}]}}]` | 앱 실행 → 노드 3개가 될 때까지 최대 10초 `window.api.listMap()` | 노드 label: `connection pool`=`기술`, `HSM 방화벽 신청`=`업무`, `배포 절차`=`업무`, `listMap().groups` 이름이 모두 `업무`·`기술`·`자료`·`성향` 중 하나, `wiki/기술/connection pool.md`에 `id:` 줄과 원래 세 줄 모두, `wiki/업무/HSM 방화벽 신청.md`에 `신청서에 IP와 포트를 적는다.`, `wiki/connection pool.md`·`wiki/네트워크` 없음, wiki 아래 `.trash`·`_images` 없음, `<tmp>/Documents/base_data_sys/ai-chat-study/.trash/` 아래 `커넥션을 미리 만들어 두고 재사용한다.`를 담은 파일 1개 이상, `calls.jsonl`에서 args에 `[주제 폴더 분류]`가 든 호출 정확히 1건이고 그 args에 `connection pool.md`·`네트워크/HSM 방화벽 신청.md`는 있고 `배포 절차.md`는 없음, `vaultNotices()` rejected 0건 (필수) | 자동 | tests/e2e/round48.test.mjs::T150 |
| T151 | wiki 밖 수정 반영 | 항목1 (회차 48 갱신) | T150과 같은 `wiki/connection pool.md`와 T150과 같은 가짜 분류 응답, 앱 실행해 노드가 `기술`로 옮겨진 뒤 | wiki 아래에서 `connection pool` 노드의 파일(본문에 `커넥션을 미리 만들어 두고 재사용한다.`가 있는 .md)의 끝에 줄 `풀 크기는 10이다.`를 덧붙임 → 최대 5초 기다림 | 그 파일 경로가 `기술/connection pool.md`, `<tmp>/user/knowledge.db`를 `sql()`로 조회한 `current_entries`의 그 노드 답 글에 `풀 크기는 10이다.` 포함, rejected 0건 | 자동 | tests/e2e/round48.test.mjs::T151 |
| T152 | 사용자 색인 보존 | 항목2 | 기본 경로 실행, `wiki/index.md`=`# base_data 색인\n\n- 사용자 색인 문장\n` | 앱 실행 → T149와 같은 save → 지식 파일이 생긴 뒤 1초 더 기다림 → 앱 종료 | `wiki/index.md` 바이트가 실행 전과 같음, listMap 노드 제목에 `base_data 색인` 없음 (필수) | 자동 | tests/e2e/round48.test.mjs::T152 |
| T153 | 색인 새로 안 만듦 | 항목2 | 기본 경로 실행, `wiki` 비어 있음(index.md 없음) | 앱 실행 → T149와 같은 save → 지식 파일이 생긴 뒤 1초 더 기다림 → 앱 종료 | `wiki/index.md` 없음 | 자동 | tests/e2e/round48.test.mjs::T153 |
| T154 | APP_DB 지정 시 그대로 | 항목1·2·8 (회차 48 갱신) | `APP_DB=<tmp>/app.db`, `HOME=<tmp>/home`, `APP_VAULT` 없음, `--user-data-dir=<tmp>/user` | 앱 실행 → T149와 같은 save → 최대 5초 기다림 | `<tmp>/vault` 아래 A1을 담은 .md 1개, `<tmp>/vault/index.md`에 `- [[몬스테라 물주기]]` 줄 있음, `<tmp>/home/Documents/base_data`·`<tmp>/home/Documents/base_data_sys` 없음 (특성) | 자동 | tests/e2e/round48.test.mjs::T154 |
| T155 | 이사 코드 삭제 | 항목3 | 앱 실행 없음 | node로 `require('<ROOT>/src/vault.js')`, `<ROOT>/main.js` 글 읽기 | 내보내기에 `adopt` 없음, `main.js`에 `ai-chat-study`·`adopt` 글자 없음 (필수) | 자동 | tests/e2e/round48.test.mjs::T155 |
| T156 | 옛 경로 무시 | 항목3 | 기본 경로 실행, `<tmp>/Documents/ai-chat-study/옛 지식.md`=`# 옛 지식\n\n옛 내용이다.\n`, `wiki` 비어 있음 | 앱 실행 → 2초 기다림 → `window.api.listMap()` → 앱 종료 | `<tmp>/Documents/ai-chat-study`에 `옛 지식.md` 1개만 있고 바이트가 실행 전과 같음, 노드 제목에 `옛 지식` 없음, `wiki` 아래 `옛 내용이다.`를 담은 파일 없음 | 자동 | tests/e2e/round48.test.mjs::T156 |
| T157 | 채팅 답의 폴더 | 항목8 | 기본 경로 실행, `localStorage.autoRec=false` 뒤 새로고침, `wiki` 비어 있음(index.md 없음), 가짜 CLI 응답 `[{match:'커넥션 풀 크기는 얼마로 잡아요?', ...reply('동시 요청 수에 맞춰 10개로 시작한다.', {title:'커넥션 풀 크기', folder:'기술'})}]` | `helpers.ask(page, '커넥션 풀 크기는 얼마로 잡아요?')` → 파일이 생길 때까지 최대 5초 | wiki 아래 .md는 `기술/커넥션 풀 크기.md` 1개뿐이고 `동시 요청 수에 맞춰 10개로 시작한다.`를 담음, 그 노드 label `기술`, `calls.jsonl`에서 args에 `커넥션 풀 크기는 얼마로 잡아요?`가 든 호출 정확히 1건이고 그 args에 `"folder"`·`업무`·`기술`·`자료`·`성향`이 모두 있음, args에 `[주제 폴더 분류]`가 든 호출 0건 (필수) | 자동 | tests/e2e/round48.test.mjs::T157 |
| T158 | 채팅 폴더 값 오류·누락 | 항목8 | T157과 같은 격리, 가짜 CLI 응답 `[{match:'질문 가', ...reply('답 가', {title:'제목 가', folder:'네트워크'})}, {match:'질문 나', ...reply('답 나', {title:'제목 나'})}]` | `helpers.ask(page,'질문 가')` → `helpers.ask(page,'질문 나')` → 파일 2개가 생길 때까지 최대 5초 | wiki 아래 .md는 `자료/제목 가.md`·`자료/제목 나.md` 2개뿐, `wiki/네트워크` 없음, 두 노드 label `자료` (가정: 네 값 밖·없음은 `자료`, 다른 해석=`기술`) | 자동 | tests/e2e/round48.test.mjs::T158 |
| T159 | 분류 실패 뒤 재시작 | 항목8 | 기본 경로 실행, T150의 `connection pool.md`·`네트워크/HSM 방화벽 신청.md`만, 가짜 CLI 응답 `[{match:'[주제 폴더 분류]', raw:'', exit:1}]` | 앱 실행 → 3초 기다림 → `listMap()` → 앱 종료 → 응답을 T150과 같은 분류 응답으로 바꿈 → 같은 `<tmp>`로 다시 실행 → 최대 10초 기다림 | 1차: 두 파일 바이트가 심은 그대로 같은 경로에 있음, 노드 제목에 `connection pool`·`HSM 방화벽 신청` 없음, `wiki/기술`·`wiki/업무` 없음, `<tmp>/Documents/base_data_sys/ai-chat-study/.trash`에 두 파일 내용 없음. 2차: T150과 같은 위치·label(`기술/connection pool.md`·`업무/HSM 방화벽 신청.md`), `[주제 폴더 분류]` 호출이 2차에 1건 (가정: CLI 실패면 옮기지도 가져오지도 않고 다음 시작 때 다시 시도, 다른 해석=가져와 `자료/`에 둠) | 자동 | tests/e2e/round48.test.mjs::T159 |
| T160 | 분류 응답 값 오류 | 항목8 | T159와 같은 두 파일, 가짜 CLI 응답 `[{match:'[주제 폴더 분류]', result:{items:[{path:'connection pool.md', folder:'네트워크'}]}}]`(HSM 항목 빠짐) | 앱 실행 → 노드 2개가 될 때까지 최대 10초 | `wiki/자료/connection pool.md`·`wiki/자료/HSM 방화벽 신청.md` 있음, `wiki/connection pool.md`·`wiki/네트워크` 없음, 두 노드 label `자료`, rejected 0건 (가정: 응답은 읽혔는데 값이 네 폴더 밖이거나 항목이 빠지면 `자료`, 다른 해석=그대로 둠) | 자동 | tests/e2e/round48.test.mjs::T160 |
| T161 | base-data-sync 결과 보존 | 항목8 | 기본 경로 실행, `wiki/index.md`=`# base_data 색인\n`, `wiki/daily/2026-12-15.md`=`# 2026-12-15 분석\n\n관찰 사실 한 줄\n`, `wiki/업무/배포 절차.md`=T150과 같음, 가짜 CLI 응답 기본(exit 1) | 앱 실행 → `배포 절차` 노드가 생길 때까지 최대 5초 → 1초 더 기다림 → 앱 종료 | `wiki/index.md`·`wiki/daily/2026-12-15.md` 바이트·경로가 실행 전과 같음, 노드 제목에 `2026-12-15 분석`·`base_data 색인` 없음, `[주제 폴더 분류]` 호출 0건(분류 대상 0개), `<tmp>/Documents/base_data_sys/ai-chat-study/.trash`에 `관찰 사실 한 줄`을 담은 파일 없음 (가정: spec.md:26·:68에 따라 최상위 `index.md`와 `daily/` 아래는 base-data-sync 결과라 앱이 읽지도 옮기지도 않음, 다른 해석=지식으로 분류해 옮김) (필수) | 자동 | tests/e2e/round48.test.mjs::T161 |
| T162 | 기존 .trash·_images 이사 | 항목8 | 기본 경로 실행, `wiki/.trash/1700000000000-abcd1234-옛.md`=`# 옛\n\n지운 글\n`, `wiki/_images/0123456789abcdef.png`=1×1 PNG(base64 `iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==`) | 앱 실행 → 2초 기다림 → `page.evaluate`로 `new Image()`에 `vaultimg://i/0123456789abcdef.png`를 넣고 load·error를 기다림 | `<tmp>/Documents/base_data_sys/ai-chat-study/.trash/1700000000000-abcd1234-옛.md`·`.../_images/0123456789abcdef.png` 바이트가 심은 것과 같음, `wiki/.trash`·`wiki/_images` 없음, 이미지 load 성공·`naturalWidth`=1, 노드 제목에 `옛` 없음 (가정: 앱이 시작 때 기존 두 폴더 내용을 옮김, 다른 해석=새로 생기는 것만 base_data_sys에 둠) | 자동 | tests/e2e/round48.test.mjs::T162 |
| T163 | 그룹은 네 폴더뿐 | 항목8 | 기본 경로 실행, T149와 같은 save로 `자료/몬스테라 물주기.md`가 생긴 뒤 | `window.api.label([id], '기술')` → 최대 5초 → `window.api.label([id], '네트워크').catch(() => 'err')` → 1초 기다림 | 1차 뒤: 파일이 `기술/몬스테라 물주기.md`, `자료/`에 .md 없음. 2차 뒤: 파일이 그대로 `기술/몬스테라 물주기.md`, `wiki/네트워크` 없음, 그 노드 label `기술`, wiki 아래 모든 .md가 `업무`·`기술`·`자료`·`성향` 중 한 폴더 바로 아래(한 단계) (가정: 네 폴더 밖 그룹 지정은 거절하거나 무시, 다른 해석=`자료`로 옮김) | 자동 | tests/e2e/round48.test.mjs::T163 |
| T164 | id 있는 지식이 폴더 밖에 있음 | 항목8 | 기본 경로 실행 1차: T149와 같은 save → `자료/몬스테라 물주기.md` 생김 → 앱 종료 → 파일을 `wiki/wiki/몬스테라 물주기.md`로 옮김(id 줄 유지), 가짜 CLI 응답 `[{match:'[주제 폴더 분류]', result:{items:[{path:'wiki/몬스테라 물주기.md', folder:'성향'}]}}]` | 같은 `<tmp>`로 다시 실행 → 최대 10초 기다림 | `wiki/성향/몬스테라 물주기.md`에 1차 save의 `id:` 줄과 A1, `listMap()` 노드 1개(중복 없음)이고 label `성향`, `wiki/wiki` 없음, `[주제 폴더 분류]` 호출 1건이고 args에 `wiki/몬스테라 물주기.md` 있음, rejected 0건 (실제 wiki/wiki/ 19개와 같은 모양) | 자동 | tests/e2e/round48.test.mjs::T164 |
| T165 | 메타 줄 저장 그대로 | 항목7 | `APP_DB` 격리(T154처럼 기본 경로 아님) | `window.api.save({mode:'new', targetId:null, title:'메타 줄', question:'메타 질문', answer:'카테고리: 업무\n갱신: 2026-12-16\n\n본문 한 줄이다.', situation:''})` → 파일이 생길 때까지 최대 5초 | `<tmp>/vault`의 그 .md에 `카테고리: 업무\n갱신: 2026-12-16\n\n본문 한 줄이다.`가 그대로 이어져 있음, `sql()`로 조회한 `current_entries` 답 글이 입력과 같음 (특성) | 자동 | tests/e2e/round48.test.mjs::T165 |

- 격리(항목 8 추가): base_data_sys는 `<tmp>/Documents/base_data_sys/ai-chat-study`다. 분류 응답은 가짜 CLI의 `match:'[주제 폴더 분류]'`로 준다. 기본 경로 실행은 `APP_DB`가 없어 가짜 CLI `$node` 치환(fake-claude.mjs:30-34)을 쓸 수 없으므로 분류 응답은 wiki 기준 상대 경로로 키를 잡는다. 같은 `<tmp>`로 다시 여는 케이스(T159·T164)는 `withApp`을 두 번 부르고 `--user-data-dir`가 같아 DB가 이어진다.
- 격리(기본 경로 실행): `<tmp>=fs.mkdtempSync(os.tmpdir()/ai-chat-study-)`. `helpers.launch(sb, { HOME: <tmp>, APP_DB: undefined, APP_VAULT: undefined, APP_PROFILE_DIR: undefined })`로 연다(`launch`가 undefined 키를 지움, `--user-data-dir=<tmp>/user`). `--user-data-dir`는 `HOME`과 달리 `app.getPath('userData')`를 옮긴다(측정 출력 `{"userData":"<tmp>/ud"}`). `APP_PROFILE_DIR`이 없으면 프로필 위치도 `os.homedir()` 기준 `<tmp>/Documents/base_data`다(src/ai.js:12-13, `wiki/index.md` 존재만 확인). DB는 `<tmp>/user/knowledge.db`(main.js:29). 지식은 `window.api.save`로 만들어 CLI를 부르지 않는다. `wiki`는 `<tmp>/Documents/base_data/wiki`다.
- 안전 확인 확대(회차 48 2바퀴): 기본 경로 실행 케이스 T149~T153·T156~T164는 아래 단언에 더해 `<ROOT>/main.js`와 `<ROOT>/src/*.js` 전부의 글에 `/getPath\(\s*['"](documents|home)['"]/`와 글자 `/Users/`가 없어야 앱을 연다. base_data_sys 경로도 `os.homedir()` 기준이어야 `HOME=<tmp>`로 격리된다. 테스트는 실제 `~/Documents/base_data_sys`를 읽거나 쓰지 않는다.
- 안전 확인(T149~T153·T156, 앱 실행 전에 단언, skip 아님): `<ROOT>/main.js`·`<ROOT>/src/vault.js` 글에 `/getPath\(\s*['"](documents|home)['"]/`·`/\badopt\b/`가 없고, `main.js`에 `ai-chat-study`가 없고, 두 파일 중 하나에 `homedir(`가 있어야 앱을 연다. 하나라도 어긋나면 그 자리에서 실패한다. 이유: `HOME`을 바꿔도 Electron `app.getPath('home')`·`getPath('documents')`는 실제 `/Users/byeonhyeongmin`을 돌려준다(측정: `HOME=<tmp>/h electron <임시 앱>` 출력 `{"home":"/Users/byeonhyeongmin","documents":"/Users/byeonhyeongmin/Documents","oshome":"<tmp>/h"}`). 지금 코드(main.js:31-33)로 기본 경로 실행을 하면 실제 `<ROOT>/knowledge/`를 동기화하고 실제 `~/Documents/ai-chat-study`에 `adopt`를 부른다. 테스트는 실제 `~/Documents/base_data`·`~/Documents/ai-chat-study`를 읽거나 쓰지 않는다.
- 구현 전 실패 확인: T149~T153·T156은 안전 확인 단언에서 실패해야 정상이다(앱을 열지 않음). T155는 단언에서 실패, T154는 지금 통과해야 정상(특성).
- 구현 전 실패 확인(2바퀴): 항목 1~3은 구현돼 안전 확인은 지금 통과한다(측정: `grep -ln "/Users/\|getPath('home')\|getPath('documents')" main.js src/*.js` 출력 없음). T149·T150·T151·T157~T164는 기대 단언에서 실패해야 정상이다. T154·T165는 지금 통과해야 정상(특성).

## 구현 계약 (회차 48)
- 기본 저장 위치는 `path.join(os.homedir(), 'Documents', 'base_data', 'wiki')`다. 개발·설치본 실행 모두 같다. `app.getPath('home'|'documents')`를 쓰지 않는다 (가정: os.homedir 기준, 다른 해석=app.getPath — HOME으로 격리할 수 없어 테스트가 실제 폴더를 건드림).
- `APP_VAULT`가 있으면 그 폴더, 없고 `APP_DB`만 있으면 `dirname(APP_DB)/vault`(지금 `rootFor`, vault.js:17 그대로).
- 저장 위치가 기본 경로일 때 최상위 `index.md`를 쓰지 않고 지식으로 읽지도 않는다. `APP_VAULT`·`APP_DB` 지정 시에는 지금처럼 쓴다 (가정: 항목2의 "base_data/wiki일 때"를 기본 경로 실행으로 읽음, 다른 해석=어디서든 안 씀).
- `src/vault.js`의 `adopt`와 내보내기, `main.js`의 옛 경로(`ai-chat-study`)·`adopt` 호출을 지운다.
- 아래 항목 8 계약은 기본 경로 실행(`APP_VAULT`·`APP_DB` 둘 다 없음)에만 적용한다. 지정 시에는 `folder`를 무시하고 지금처럼 쓴다(index.md·`.trash`·`_images`는 vault 안, 그룹 자유, T154).
- 저장 위치: 지식 파일은 `wiki/{업무|기술|자료|성향}/<제목>.md` 한 단계에만 둔다. 앱 그룹 = 이 네 이름. wiki 최상위·하위 그룹 폴더에 지식을 쓰지 않는다. 그룹이 없거나 네 이름 밖이면 `자료`다(T149·T158).
- 그룹 지정(`label`·`arrange`·`nest` 등)이 네 이름 밖이면 거절하거나 무시하고 파일·label을 바꾸지 않는다(T163).
- 답 메타: `ask`가 보내는 `[출력 형식]` JSON 형식에 `"folder": "업무|기술|자료|성향"` 키를 더하고, 프롬프트에 네 이름을 모두 적는다. `api.ask` 반환에 `folder`를 담고, 화면은 `api.save` 항목에 `folder`로 넘긴다. 추가 CLI 호출은 없다(T157).
- 시작 분류: 시작 동기화 때 네 폴더 밖(최상위 `index.md`, `daily/` 아래, 점으로 시작하는 폴더·파일 제외)의 .md가 1개 이상이면 `run('Haiku', ...)`를 1번 부른다. 호출 args(시스템 프롬프트 또는 프롬프트)에 고정 문구 `[주제 폴더 분류]`와 각 파일의 wiki 기준 상대 경로(`/` 구분)를 넣는다. 답은 JSON `{"items":[{"path":"<상대 경로>","folder":"업무|기술|자료|성향"}]}`이고, 값이 네 이름 밖이거나 항목이 빠지면 `자료`다(T160). 대상 0개면 부르지 않는다(T161). CLI 실패(종료코드 비0, JSON 아님)면 그 파일들을 옮기지도 가져오지도 않고 바이트 그대로 두며, 다음 시작 때 다시 부른다(T159). id 있는 파일도 같은 규칙으로 옮기고 노드를 새로 만들지 않는다(T164).
- 시작 동기화가 아닌 동기화(파일 감시·DB 변경)에서는 네 폴더 밖 .md를 가져오지도 옮기지도 않고 바이트 그대로 두며, 다음 시작 때 분류한다 (가정: 항목 8의 "앱 시작 때"대로 읽음, 다른 해석=실행 중에도 바로 분류 호출).
- `wiki/index.md`·`wiki/daily/` 아래는 읽지도 옮기지도 쓰지도 않는다(T152·T153·T161).
- 휴지통·그림: `.trash/`·`_images/`는 `path.join(os.homedir(), 'Documents', 'base_data_sys', 'ai-chat-study')` 아래에 둔다. `vaultimg://i/<이름>`은 그 `_images`에서 읽는다. 시작 때 `wiki/.trash`·`wiki/_images`가 있으면 내용을 같은 이름으로 그 아래로 옮기고 빈 폴더를 지운다(T162).
- 항목 5~7(화면): 지도에서 지식을 열면 떠 있는 탭 창 하나에 탭을 더하거나 이미 열린 탭으로 간다. 본문의 `카테고리: …`·`갱신: …` 줄은 화면에서만 태그로 바꾸고 저장 글·DB 답은 바꾸지 않는다(T165). 자동 케이스 없음, improve가 화면으로 본다.
- ⌘W(항목 6): 본 창에 탭 창이 열려 있으면 지금 탭만 닫고 본 창·앱은 그대로다. 마지막 탭을 닫으면 탭 창도 사라진다. 탭 창이 없으면 지금 동작(Electron 기본 메뉴 `창 닫기`가 본 창을 닫고 `main.on('closed')`로 앱 종료, main.js:69)을 유지한다. 지식 창(`detail`)의 ⌘W는 지금 그대로다. 앱은 지금 `Menu`를 정하지 않는다(`grep -n Menu main.js` 출력 없음).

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

- T33: 개선 회차 46 항목 8로 대체(제목이 질문 앞 10글자 → 핵심 키워드 20자 이하, 대체 케이스 없음)
- T133: 개선 회차 46 항목 6으로 대체(점수 0.82 후보는 0.9 미만이라 추천되지 않음, 대체 케이스 없음)
- 후보 회차48-1: `APP_VAULT` 지정 시 동작 그대로(T154가 같은 `rootFor` 분기를 APP_DB로 확인)
- 후보 회차48-2: wiki 자리가 파일일 때 알림(vault.js:248·:377-379 기존 오류 처리, 이번 항목 밖)
- 후보 회차48-3: 하위 폴더의 `index.md` 처리(항목2는 최상위만 대상)
- 후보 회차48-4: 설치본(`app.isPackaged`) 실행 경로(테스트에서 패키지 앱을 띄우지 않음, 항목1이 개발·설치 같은 식이라 T149로 확인)
- 후보 회차48-5: 항목 5 탭 창 열기·같은 지식 탭 이동·끌어 옮기기(화면 상태만, 저장 없음. improve가 화면으로 봄)
- 후보 회차48-6: 항목 6 ⌘W 키 입력(Playwright 키 입력이 macOS 네이티브 메뉴 accelerator를 거치는지 확인 안 함, 거치지 않으면 거짓 통과. 계약만 `## 구현 계약 (회차 48)`에 둠)
- 후보 회차48-7: 항목 7 태그 모양·가로 정렬(화면 스타일만, 저장 불변은 T165)
- 후보 회차48-8: 분류 응답 `not json`(T159의 CLI 실패와 같은 분기)
- 후보 회차48-9: 실제 규모(21개) 한 번 묶음 분류(T150이 2개로 같은 1회 호출을 확인)
- 후보 회차48-10: 지식 삭제 때 휴지통 위치(T150이 같은 휴지통 이동으로 base_data_sys `.trash`를 확인)
- 후보 회차48-11: base_data_sys `.trash`에 같은 이름이 이미 있을 때 이사(이름에 시각·uuid가 붙어 겹칠 일이 드묾)
- 후보 회차48-13: 앱 실행 중 네 폴더 밖에 새로 만든 .md(계약상 다음 시작 때 분류, T159·T150이 시작 분류를 확인)
- 후보 회차48-12: 네 폴더 아래 하위 폴더(`기술/네트워크/x.md`)를 사용자가 만들 때(T163이 앱 쪽 그룹 제한만 확인)
