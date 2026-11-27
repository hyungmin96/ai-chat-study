# 테스트 케이스

근거: docs/spec.md(승인 2026-11-26), docs/pm/brief.html(확정 시안 C), docs/dev/tdd-candidates.md(사용자 선택: 채택 31, 제외 5).
실행: `node --test --test-force-exit tests/e2e/round13.test.mjs tests/e2e/round14.test.mjs tests/e2e/round15.test.mjs tests/e2e/round18.test.mjs tests/e2e/round18-review.test.mjs tests/e2e/round18-fold.test.mjs tests/e2e/round18-pane.test.mjs`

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
| T117 | 연관 목록 | 항목36 | 선 3개(들어옴·나감)·하위 1·남의 선 | 창 열기 | `연관 지식 3`, 만든 순 `비교 →`·`바탕 ←`·`→`, 하위 제외, 선 없으면 `.rel` 0 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T117 |
| T118 | 옆 칸 읽기 전용 | 항목37 | 연관 지식 3, 점검 켬 | 연관 줄 클릭 | 칸에 제목·자기 문답·답 보임, 기준 지식 줄 `지금 보는 지식` 비활성, 편집·채점 버튼 없음 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T118 |
| T119 | 여러 칸·다시 누르기 | 항목37 | 연관 지식과 그 너머 1 | 3개 열고 칸에서 1개 더, 다시 누르기 | 칸 4개, 다시 눌러도 4개·`.flash`·그 칸으로 스크롤 | 자동 | tests/e2e/round18-pane.test.mjs::T119 |
| T120 | 창 너비·위치 | 항목37 | 기본·오른쪽 끝·화면 가득 너비 | 칸 1·2개 → 모두 닫기 | 승인 조건의 식대로 너비·x, 높이 그대로, 닫으면 원래 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T120 |
| T121 | 칸 높이·고정 | 항목37 | 열 수 1인 너비 | 칸 1 → 3, 스크롤 | 1개는 전체, 넘으면 절반, 기준 지식 고정 | 자동 | tests/e2e/round18-pane.test.mjs::T121 |
| T122 | 크게·닫기 | 항목38 | 칸 3개 | 제목 줄 두 번 ×2 → ✕ → `옆 칸 모두 닫기` | 가득/원래, 해당 칸만 닫힘, 모두 닫히면 원래 너비 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T122 |
| T123 | Esc 순서 | 항목38 | 칸 2개·하나 크게 | Esc 반복 | 크게 해제 → 마지막 칸 → 남은 칸 → 창 닫기 | 자동 | tests/e2e/round18-pane.test.mjs::T123 |
| T124 | 다른 지식 | 항목38 | 칸 열림, 지도 | 지도에서 다른 지식 클릭 | 칸 0·원래 너비·새 지식의 목록 | 자동 | tests/e2e/round18-pane.test.mjs::T124 |
| T125 | 칸 유지·갱신 | 항목38 | 칸 1·점검 켬 | 이름·끊기·새 선·덧붙여 저장 | 칸·너비·점검 유지, 목록·칸 내용 갱신 | 자동 | tests/e2e/round18-pane.test.mjs::T125 |
| T126 | 없어진 칸 | 항목38 | 칸 3개 | 삭제·합치기·여러 개 삭제 | 없어진 칸만 닫힘 | 자동 | tests/e2e/round18-pane.test.mjs::T126 |
| T127 | 떠올리기 | 항목36 | 떠올리는 중 창 | 끝내기 | 목록 없음 → 나타남 | 자동 | tests/e2e/round18-pane.test.mjs::T127 |
| T128 | 삭제 복사본 | 항목39 | 선으로 이은 지식 | 삭제·여러 개 삭제, 복사 뒤 체크하고 삭제 | 복사본 안 생김·선만 삭제, 문구 `다른 지식에 복사한 내용도 지우기`, 복사본 삭제 동작 유지 (필수) | 자동 | tests/e2e/round18-pane.test.mjs::T128 |

선택자(항목 35~39): `.rel`(`small`, `button`의 제목·`.nm`, `aria-pressed`) `#kpSide` `#kpCloseAll` `#kpCells` `.cell`(`.big`·`.flash`, `h2`, `.ch`, 버튼 `옆 칸 닫기`).

## 제외`로 옮겼고 위 `실행:` 명령은 이 파일만 돌린다(이전 테스트 파일은 `--user-data-dir` 없이 앱을 열어 실행하지 않는다).

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T32 | 점검용 문답 저장 제외 | 항목1 | 지식 1개, 자동 분류 켬, 가짜 CLI `knowledge:false`(append·new 각 1회, relatedIds=[그 지식]) | 질문 2번 보내기 | 노드 1·문답 1 그대로, 두 답의 `.cardBtn` 활성(`aria-label="카드로 저장"`), `#log .old`에 `예전에 물은 것`+`몬스테라 물주기`, 오류 0줄 (필수) | 자동 | tests/e2e/round13.test.mjs::T32 |
| T33 | 수동 저장 | 항목1 | 빈 DB, `knowledge:false` | 답의 `.cardBtn` → 카드 `저장` | 누르기 전 0·0, 누른 뒤 노드 1·문답 1(제목 `퀴즈 지식`), 버튼 `저장됨` 비활성 | 자동 | tests/e2e/round13.test.mjs::T33 |
| T34 | 프롬프트 지시 | 항목1 | 빈 DB | 질문 보내기 | CLI가 받은 프롬프트에 `"knowledge"`와 `퀴즈 요청·채점·답 제출·잡담이면 false` (필수) | 자동 | tests/e2e/round13.test.mjs::T34 |
| T35 | 저장 유지 | 항목1 | 빈 DB, 자동 분류 켬 | `knowledge:true` 답 1회, 필드 없는 답 1회 | 노드 2·문답 2, 두 답 모두 `저장됨` (특성) | 자동 | tests/e2e/round13.test.mjs::T35 |
| T36 | 분류 프롬프트 | 항목2 | 지식 2개(문답 2개·1개) | 질문 보내기 | 지식 줄 `id<TAB>제목` 유지, 기존 질문 3개 모두 포함, `기존 지식의 하위 개념이거나 조건·시점이 다른 상황이면 branch(새 제목), 같은 질문의 보충·재질문만 append` 포함, `같은 주제의 추가 문답이면 append` 없음 (필수) | 자동 | tests/e2e/round13.test.mjs::T36 |
| T37 | 최근 5개 | 항목2 | 문답 2개 지식(먼저 생성), 문답 7개 지식 | 질문 보내기 | 프롬프트의 기존 질문 = 7개 지식의 3~7번과 2개 지식의 1·2번뿐 (가정: 5개 제한은 지식마다, 다른 해석=전체 5개) | 자동 | tests/e2e/round13.test.mjs::T37 |
| T38 | 지식 없음 | 항목2 | 빈 DB | 질문 보내기 | 프롬프트에 `(없음)`과 새 규칙 문장, 답 1건 저장 | 자동 | tests/e2e/round13.test.mjs::T38 |
| T39 | 지도 검색 강조 | 항목3 | 지식 3개(하나는 덧붙임 있음), 지도 열림 | `#searchOpen` → `#mapSearch`에 제목의 말 + Enter, 질문·답·덧붙인 문답에만 있는 말, 빈 값 + Enter | 제목이 맞는 노드만 `.hit`, 나머지 불투명도<1. 본문의 말은 `제목에 맞는 지식이 없어요.`와 직전 강조 유지. 빈 값이면 `.hit` 0개·모두 불투명도 1 (필수) | 자동 | tests/e2e/round13.test.mjs::T39 |
| T40 | Enter | 항목3 | 지식 4개(`김치` 제목 2개), 지도 열림 | `#searchOpen` → `김치` + Enter | 첫 결과 `김치 발효`가 지도 가운데(오차 5px 미만), 지식 창 1개가 열리고 `#kpTitle`=`김치 발효`, 상자는 닫히고 두 노드 `.hit` (가정: 첫 결과=생성 순서가 가장 앞, 다른 해석=다른 정렬) | 자동 | tests/e2e/round13.test.mjs::T40 |
| T41 | 검색 0건 | 항목3 | 지식 3개, 지도 열림 | 없는 말 + Enter → Esc | 안내 문구만 보이고 흐려지는 노드·새 창 없음, 지도 transform 그대로, Esc면 상자 닫힘 | 자동 | tests/e2e/round13.test.mjs::T41 |
| T42 | search IPC | 항목3 | 지식 4개 | `window.api.search(text)` 호출, 지식 삭제 후 재호출 | 제목이 맞는 지식 id 배열: `%`는 그 글자가 제목에 든 지식만, 본문에만 있는 말·`_`·SQL 조각·빈 값·공백·undefined·숫자·10만 자는 `[]`, 지운 지식 제외 (가정: 잘못된 값은 `[]`, 다른 해석=오류) | 자동 | tests/e2e/round13.test.mjs::T42 |
| T43 | 점검 토글 | 항목4 | 문답 3개 지식, 지식 창 | `#kpQuiz`(문구 `점검`) 켜기 → 둘째 `답 보기` → 끄기 | 처음 `aria-pressed=false`·답 3개. 켜면 true·답 0개·질문 3개·`답 보기` 3개. 누르면 둘째 답만 보임. 끄면 답 3개·`답 보기` 0개. CLI 호출 0회 (필수) | 자동 | tests/e2e/round13.test.mjs::T43 |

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
| T45 | 물결표 하나 | 항목1 | 빈 DB, 답에 문단·목록·표의 물결표 하나(`2~5일 또는 2~7일` 등) | 질문 → 노드 클릭 → `점검` → `답 보기` | `#log .ai`·`#kpList .a`(점검 펼침 포함) 글에 `2~5일 또는 2~7일`·`10~20도, 습도 40~60%`·`봄~여름`·`7~10일` 그대로, `del` 0개 (필수) | 자동 | tests/e2e/round14.test.mjs::T45 |
| T46 | 취소선 유지 | 항목1 | 빈 DB, 답에 `~~사흘~~` | 질문 → 노드 클릭 | `#log .ai del`·`#kpList del` 글 = `사흘` 1개 (특성) | 자동 | tests/e2e/round14.test.mjs::T46 |
| T47 | 분류 프롬프트 | 항목2 | 부모·자식 지식 2개 | 질문 보내기 | 프롬프트에 줄 `부모id<TAB>부모 지식<TAB>상위:없음`, `자식id<TAB>자식 지식<TAB>상위:부모id`, 설명 `id<TAB>제목<TAB>상위:`, `같은 개념의 조건·시점만 다르면 그 지식의 상위를 targetId로 branch(형제), 상위가 없으면 그 지식 아래 branch` (필수) (가정: 기존 규칙 문장은 그대로 두고 추가, 다른 해석=교체) | 자동 | tests/e2e/round14.test.mjs::T47 |
| T48 | 상위 갱신 | 항목2 | 조부-부모-자식 3단 | 질문 → 부모 삭제 후 질문 → 조부 삭제 후 질문 | 자식 줄 상위가 부모 id → 조부 id → `없음` (가정: 상위는 지금 지도의 바로 위 지식, 다른 해석=만들 때의 상위) | 자동 | tests/e2e/round14.test.mjs::T48 |
| T49 | 하위 가지 포함 | 항목3 | 뿌리(문답2)-자식 하나(2)·자식 둘(1), 자식 하나-손자(1), 무관 지식(1). 생성 순서는 하나→둘→손자 | 뿌리 창에서 `#kpTree` 켜기 → 끄기 | 처음 `aria-pressed=false`·질문 2개. 켜면 순서 `뿌리 질문1·2, 자식 하나, 하나 질문1·2, 손자 지식, 손자 질문, 자식 둘, 둘 질문`(`h2.sub` 3개), 답 모두 보임, `.tools`는 `뿌리 질문2`의 1개뿐. 끄면 질문 2개·`h2.sub` 0개. CLI 0회 (필수) (가정: 형제는 만든 순, 자손은 자기 문답만(선으로 비친 문답 제외), 다른 해석=다른 순서·비친 문답 포함) | 자동 | tests/e2e/round14.test.mjs::T49 |
| T50 | 하위 포함+점검 | 항목3 | T49 DB | `#kpQuiz` → `#kpTree` → 손자 `답 보기` → `#kpQuiz` 끄기 | 답 0개·`답 보기` 6개 → 손자 답만 보임·5개 → 끄면 답 6개 | 자동 | tests/e2e/round14.test.mjs::T50 |
| T51 | 하위 없음 | 항목3 | T49 DB에서 자손 3개 삭제 | 뿌리 창에서 `#kpTree` | `aria-pressed=true`, 질문 2개 그대로, `h2.sub` 0개 | 자동 | tests/e2e/round14.test.mjs::T51 |
| T52 | 알았어·헷갈려 | 항목4 | 지식 2개(문답 2·1) | 점검 → 둘째 `답 보기` → `헷갈려` → 앱 재시작 → 점검 → `알았어` | 펼치기 전 `.know`·`.unsure` 0개, 펼치면 문구 `알았어`·`헷갈려`. 누른 뒤와 재시작 뒤 그 문답 meta에만 `헷갈림`, `점검 지식` 노드만 `.weak`. `알았어` 뒤 둘 다 없음. CLI 0회 (필수) | 자동 | tests/e2e/round14.test.mjs::T52 |
| T53 | 마지막 결과·추가 전용 | 항목4 | 같은 DB | 첫째·둘째 `헷갈려`, 첫째 `알았어`, 둘째 `알았어`, 둘째 `헷갈려` → 둘째를 다른 지식으로 이동 | 하나라도 마지막이 헷갈려면 `.weak`, 모두 알았어면 해제. 새 표 1개에 행 5개, update·delete 거부. 옮긴 뒤 `다른 지식`만 `.weak` (가정: 표시는 옮긴 문답을 따라감, 다른 해석=원래 지식에 남음) | 자동 | tests/e2e/round14.test.mjs::T53 |
| T54 | 점검 뒤 삭제 | 항목4 | 점검 결과가 있는 지식 3개(하나는 채팅 저장) | 지식 삭제(`window.api.remove`), 채팅 삭제(`removeChat`) | 두 삭제 모두 성공, 남은 지식·문답 1개, 그 노드 `.weak` 유지 (필수) | 자동 | tests/e2e/round14.test.mjs::T54 |
| T55 | grade IPC | 항목4 | 지식 2개 | `window.api.grade`에 없는 id·문자 id·undefined·`maybe`·결과 없음·숫자·SQL 조각 → 올바른 호출 | 잘못된 7건 모두 reject·`.weak` 0개, 올바른 호출 뒤(다시 읽기) 그 노드 `.weak` (가정: 잘못된 값은 오류, 다른 해석=무시) | 자동 | tests/e2e/round14.test.mjs::T55 |
| T56 | 자손 표시·검색 | 항목3·4 | T49 DB | 뿌리 창 `#kpTree` → 손자 문답 `헷갈려` → 지도 검색 `손자`, `남남` | 손자 meta에만 `헷갈림`, `손자 지식`만 `.weak`(뿌리 아님). 검색 중에도 `.hit`과 `.weak` 함께 유지 (가정: 표시는 문답이 속한 지식에, 다른 해석=창을 연 지식에) | 자동 | tests/e2e/round14.test.mjs::T56 |
| T57 | 위치 글(가지) | 항목5 | 지식 2개, 가짜 CLI branch(targetId=A) | 질문 → `.savedAt` 클릭 | 글 `「몬스테라 물주기」 아래 새 가지`. 누르면 `#map` 열림, 지식 창 제목 `겨울 물주기`, 그 노드가 지도 가운데(5px 미만) (필수) | 자동 | tests/e2e/round14.test.mjs::T57 |
| T58 | 덧붙임·새 주제·카드 | 항목5 | 같은 DB | append 자동, new 자동, 카드 저장(append 제안 그대로 / `새 주제`로 변경), 지도 열고 첫 글 클릭 | 글 `「몬스테라 물주기」에 덧붙임`·`새 주제`, 카드 저장 전 0개, 저장 뒤 고른 위치. 클릭 → 창 제목 `몬스테라 물주기`·가운데 | 자동 | tests/e2e/round14.test.mjs::T58 |
| T59 | 위치 글 없음 | 항목5 | 빈 DB | `knowledge:false` 답, 자동 분류 끔 답, 저장된 답의 지식을 우클릭 `삭제` | 저장 안 된 답 `.savedAt` 0개, 저장된 답은 `새 주제` → 삭제 뒤 0개(버튼 `카드로 저장`) | 자동 | tests/e2e/round14.test.mjs::T59 |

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
| T64 | 새 주제로 모으기 | 항목2 | 뿌리 `TCP 연결`·`혼잡 제어`, `TCP 연결` 아래 `타임 대기` | 가짜 CLI new `TCP 개념`, children=[뿌리 둘] → 재시작 | 프롬프트에 `"children"`과 `새 지식이 기존 최상위 지식들의 상위 개념이면 그 id를 children에`. 두 뿌리의 상위 = 새 지식, `타임 대기`는 그대로, 선 3개, `reparents` 2행, `.savedAt` = `새 주제 · 「TCP 연결」 등 2개를 아래로 모음`, 재시작 뒤 같음 (필수) (가정: 기존 글 뒤에 ` · `로 잇고 제목은 children 중 첫 지식, 다른 해석=다른 구분·글 대체) | 자동 | tests/e2e/round15.test.mjs::T64 |
| T65 | 새 가지로 모으기 | 항목2 | 뿌리 `네트워크`·`혼잡 제어` | branch(네트워크 아래 `TCP 개념`), children=[혼잡 제어] | `.savedAt` = `「네트워크」 아래 새 가지 · 「혼잡 제어」을 아래로 모음`, 혼잡 제어 → TCP 개념 → 네트워크, 1행 | 자동 | tests/e2e/round15.test.mjs::T65 |
| T66 | 잘못된 id·순환 | 항목2 | 뿌리 갑·을, 갑 아래 병 | new children=[없는 id, 병, 7, null, 을, 을] → 병 아래 branch children=[갑] → 갑 아래 branch children=[갑] | 첫 번째는 을만 1번 이동(`새 주제 · 「을」을 아래로 모음`), 뒤 둘은 이동 없이 저장되고 글에 `모음` 없음, `reparents` 1행 (필수) | 자동 | tests/e2e/round15.test.mjs::T66 |
| T67 | append·형식 오류 | 항목2 | 뿌리 갑·을 | append(갑) children=[을] → new에 children=문자열·객체·숫자·null·[] → children=[을] | 덧붙임과 형식 오류 6건은 저장만 되고(`「갑」에 덧붙임`, `새 주제`) 오류 0줄·0행. 마지막 정상 배열은 을을 옮김·1행 (가정: 배열이 아니면 없는 것으로 보고 답은 받음, 다른 해석=답 오류) | 자동 | tests/e2e/round15.test.mjs::T67 |
| T68 | 저장 카드 | 항목2 | 뿌리 갑·을·정, `knowledge:false` | children=[갑,을] → 을 삭제 → 카드 `저장` / children=[정] → `정 아래 새 가지` / children=[정] → `정에 덧붙임` | 저장 전 0행. 첫 저장은 갑만 이동(`새 주제 · 「갑」을 아래로 모음`). 나머지 둘은 이동 없음(`「정」 아래 새 가지`, `「정」에 덧붙임`), `reparents` 1행 (필수) (가정: 판정은 저장 시점의 지도 기준, 다른 해석=답을 받은 시점) | 자동 | tests/e2e/round15.test.mjs::T68 |
| T69 | 헷갈린 것만 | 항목3 | 문답 2개 지식, 둘째 `unsure` | `점검` → `헷갈린 것만` 켜기·끄기·켜기 → `점검` 끄기 → 켜기 | 점검 전 `#kpUnsure` 0개. 켜면 `aria-pressed=false`·질문 2개. 토글 켜면 둘째만·답 0개·`답 보기` 1개·`덧붙임 1` 유지. 점검 끄면 토글 0개·답 2개. 다시 켜면 토글 false. CLI 0회 (필수) (가정: 점검을 다시 켜면 토글은 꺼진 상태, 다른 해석=이전 상태) | 자동 | tests/e2e/round15.test.mjs::T69 |
| T70 | 하위 가지와 함께 | 항목3 | T49와 같은 나무, 뿌리2·손자 `unsure`, 하나1은 `unsure` 뒤 `know`, 남남 `unsure` | 뿌리 창 `점검` → `헷갈린 것만` → `#kpTree` 켜기·끄기·켜기 → 토글 끄기 | 나무 끔: `뿌리 질문2`만. 켬: `뿌리 질문2, 손자 지식, 손자 질문`(`자식 하나`·`자식 둘` 머리 숨김). 토글 끄면 전체 9줄 (필수) (가정: 대상 없는 중간 머리는 자손에 대상이 있어도 숨김, 다른 해석=경로로 남김) | 자동 | tests/e2e/round15.test.mjs::T70 |
| T71 | 대상 없음 | 항목3 | 손자만 `unsure` | 뿌리 창 `점검` → `헷갈린 것만` → `#kpTree` 켜기·끄기 → 토글 끄기 | 대상 0개면 `헷갈린 문답이 없어요` 보이고 질문·`답 보기` 0개. 나무를 켜 대상이 생기면 글 사라짐. 토글 끄면 글 없음·질문 2개 | 자동 | tests/e2e/round15.test.mjs::T71 |
| T72 | 알았어 뒤 남기 | 항목3 | 둘째 `unsure` | 토글 켬 → 답 보기 → `알았어` → `#kpTree` → 토글 다시 켜기 / 창 다시 열기 | 누른 뒤 `헷갈림`·지도 `.weak`는 사라지지만 그 문답과 펼친 답은 남음(`#kpTree`를 눌러도). 토글을 다시 켜면 0개+안내 글, 창을 다시 열고 켜도 0개+안내 글. CLI 0회 (필수) | 자동 | tests/e2e/round15.test.mjs::T72 |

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
| T73 | 바꾸기: 새 가지 | 항목14 | 네트워크(그룹 기초)·TCP, AI가 TCP 아래 새 가지 저장 | `.moveBtn` → `#pickBar` → 네트워크 → `#pickMenu` 새 가지 | 상위=네트워크, 그룹 기초, 글 `「네트워크」 아래 새 가지`, 자기는 흐림 (필수) | 자동 | tests/e2e/round18.test.mjs::T73 |
| T74 | 바꾸기: 덧붙인 답 | 항목14 | TCP·UDP, TCP에 덧붙인 답 | 바꾸기 → UDP 덧붙임 → 다시 바꾸기 → TCP 새 가지 | 문답 하나만 이동, 제목 칸에 질문 앞 40자, 새 가지에 그 문답 1개 | 자동 | tests/e2e/round18.test.mjs::T74 |
| T75 | 바꾸기: 취소·합치기 | 항목14 | 새 지식과 연결선 3개(이름 있음) | Esc → 바꾸기 → 대상에 덧붙임 | Esc는 변화 없음. 합치면 선이 이름과 함께 대상으로, 겹치면 대상의 선만 | 자동 | tests/e2e/round18.test.mjs::T75 |
| T76 | 선택 삭제 | 항목15 | 뿌리-가운데-잎 | 입력 중 ⌘A, 지도 ⌘A, Esc, 영역 선택 → 삭제 | 입력 중 `#selBar` 0, 3개 선택, `#dropDlg` 체크박스 0·`취소` 초점, 삭제 뒤 잎의 상위=뿌리 | 자동 | tests/e2e/round18.test.mjs::T76 |
| T77 | 떠올리는 중 차단 | 항목14·15·18·19 | 떠올리기 중 | ⌘A, 영역 선택, 우클릭 | `.moveBtn`·`#lonely`·`#copyTo` 비활성, `#selBar` 0 | 자동 | tests/e2e/round18.test.mjs::T77 |
| T78 | 묶기·되돌리기 | 항목16 | 부모-자식, 남남 | 부모 선택 → 그룹 `망` → 자식까지 → `#groupUndo` | 2개 선택지, 두 지식 그룹 `망`, `.grp` 보임·`.cat` 0, 되돌리면 자리·소속 원래대로 (필수) | 자동 | tests/e2e/round18.test.mjs::T78 |
| T79 | 모으기·테두리·상속·빼기 | 항목16 | 최상위 3개 | ⌘A 묶기 → 테두리 끌기 → 새 하위 저장 → 빈 이름 | 겹침 없음, 구성원이 같은 거리 이동·위치 저장, 새 하위 같은 그룹, 빼면 자리 유지 | 자동 | tests/e2e/round18.test.mjs::T79 |
| T80 | 다른 그룹 하위 | 항목16 | 상위-하위(그룹 둘째) | 상위만 `첫째`로 → 상위 끌기 | 물음 없음, 하위 그룹·위치 그대로 | 자동 | tests/e2e/round18.test.mjs::T80 |
| T81 | 관계 이름 | 항목17 | 두 지식 | 선 긋기 → 이름 → 우클릭 `이름 바꾸기` → 재시작 | `.react-flow__edge-text`에 이름, 바꾼 이름 유지 (필수) | 자동 | tests/e2e/round18.test.mjs::T81 |
| T82 | 관계 이름 예외 | 항목17 | 두 지식 | 선 긋기 → Esc → 다시 긋기 → 40자 | 이름 없는 선 1개, `#toast` 이미 이어짐·입력창 0, 30자 | 자동 | tests/e2e/round18.test.mjs::T82 |
| T83 | 연결 없음 | 항목18 | 상위-하위, 선, 혼자 2개 | `#lonely` → Esc | `연결 없음 2`, hit 2·miss 3, 해제 | 자동 | tests/e2e/round18.test.mjs::T83 |
| T84 | 연결 없음 0 | 항목18 | 상위-하위 | 지도 열기 | `연결 없음 0` 비활성 | 자동 | tests/e2e/round18.test.mjs::T84 |
| T85 | 복사 | 항목19 | 원본-딸림(갑), 저쪽(을), 점검·연결선 | `#copyTo` → 을 → 자식까지 | 사본 2개(그룹 을, 모양 유지, 점검·선 없음), 대상 오른쪽 (필수) | 자동 | tests/e2e/round18.test.mjs::T85 |
| T86 | 복사 예외 | 항목19 | 같은 DB 구성 | 대상 목록 → 새 그룹 빈 이름 → `병` → 이 지식만 → 원본에 덧붙임 | 자기 그룹 없음, 거절 글, 사본 1개, 사본 문답 불변 | 자동 | tests/e2e/round18.test.mjs::T86 |
| T87 | 원형 노드 | 항목20 | 긴 제목 포함 3개 | 지도 → 떠올리기 → `?` | 104×104 원, 3줄 생략, 반지름 182·덩어리 224, 채점 버튼 원 아래 | 자동 | tests/e2e/round18.test.mjs::T87 |
| T88 | 미니맵 원 | 항목21 | 3개 | 지도 열기 | `.mini circle.dot` 3개, r=52, 중심=지식 중심, rect 점 0 (필수) | 자동 | tests/e2e/round18.test.mjs::T88 |
| T89 | 복습 예정일 | 항목22 | 지난 날짜 점검 기록을 가진 지식 13개 | 지도 열기 | `#reviewStart`가 `오늘 복습 6`(3→7→14→30일, 헷갈리면 다음 날·처음부터, 이른 알았어 무시, 하루 끝 결과) (필수) | 자동 | tests/e2e/round18-review.test.mjs::T89 |
| T90 | 개수 선택·순서 | 항목23·24 | 대상 7개(헷갈림 2) | 버튼 → Esc → 버튼 → 전부 → `다음` 반복 | 선택지 `5개`·`전부 7개`, Esc로 닫힘, 헷갈림→예정일→만든 순, 끝 `본 지식 7개 · 알았어 0개` | 자동 | tests/e2e/round18-review.test.mjs::T90 |
| T91 | 고른 개수 기억 | 항목23 | 대상 12개 | 5개 선택 → 앱 다시 켬 → 버튼 | 선택지 5·10·전부 12, 다시 켜면 `5개`가 눌린 상태 | 자동 | tests/e2e/round18-review.test.mjs::T91 |
| T92 | 복습 진행 | 항목24 | 대상 3개 | 버튼 → Esc → 이어서 → 알았어·헷갈려·넘김 | 버튼 숨김, `.cur` 이동, 창 점검 켬, `다음 (i/3)`, `본 지식 3개 · 알았어 1개`, `오늘 복습 1` (필수) | 자동 | tests/e2e/round18-review.test.mjs::T92 |
| T93 | 끝내기 | 항목24 | 대상 2개 | 버튼 → `끝내기` | 창 닫힘, `본 지식 0개 · 알았어 0개`, AI 호출 0 | 자동 | tests/e2e/round18-review.test.mjs::T93 |
| T94 | 제목 줄 | 항목25 | 제목 헷갈림 1, 답 헷갈림 1 | 복습 창에서 제목 `알았어` | `#titleRow`는 제목 헷갈린 대상만, `node_grades` know, 지도 표시 사라짐 (필수) | 자동 | tests/e2e/round18-review.test.mjs::T94 |
| T95 | 새 지식 점검 | 항목26 | 오늘 점검 1, 새 지식 2 | 버튼 → 다음 2번 | `새 지식 점검 2` → `1/2`, 만든 순, 끝 화면 | 자동 | tests/e2e/round18-review.test.mjs::T95 |
| T96 | 비활성 | 항목23 | 모두 오늘 알았어 → 새 지식 2 추가 | `가리고 떠올리기` | `오늘 복습 0` 비활성, `새 지식 점검 2` 활성, 떠올리는 중 비활성 | 자동 | tests/e2e/round18-review.test.mjs::T96 |
| T97 | 남은 대상 창 | 항목27 | 대상 2, 대상 아님 1 | hover·클릭 | 남은 대상은 풍선 없음·점검 켬·`다음`은 차례만, 대상 아니면 평소대로 (필수) | 자동 | tests/e2e/round18-review.test.mjs::T97 |
| T98 | 복습 중 삭제 | 항목27 | 대상 3개 | 넘긴 것·차례·마지막 삭제 | `1/2` → `1/1`, `.cur` 이동, 창의 `다음 (1/1)` | 자동 | tests/e2e/round18-review.test.mjs::T98 |
| T99 | 복습 종료·겹침 | 항목24·27 | 대상 2, 하위 1 | ⌘A → 지도 닫기 → 다시 시작 → 떠올리기 | 선택 줄과 상태 줄 안 겹침, 종료되고 창 닫힘 | 자동 | tests/e2e/round18-review.test.mjs::T99 |
| T100 | 배율 단계 | 항목28 | 그룹 갑(3단)·을(1) | 100·70·69·40·39% | 70% 이상 전부, 40~70% 맨 위와 `아래 2`, 40% 아래 `.fold.group`(이름·지식 n) (필수) | 자동 | tests/e2e/round18-fold.test.mjs::T100 |
| T101 | 헷갈림 표시 | 항목28 | 갑 끝 지식이 헷갈림 | 50·30% | 맨 위 원에는 없음, 상자에 `헷갈림 1` | 자동 | tests/e2e/round18-fold.test.mjs::T101 |
| T102 | 그룹 없는 가지 | 항목29 | 그룹 아래 풀린 가지, 혼자 | 30·50% | `.fold.pill`(지식 1개면 지식 줄 없음), 50%는 맨 위 원과 `아래 1` | 자동 | tests/e2e/round18-fold.test.mjs::T102 |
| T103 | 상자 클릭 | 항목30 | 30% | 상자·이름표 클릭 | 70%, 그 덩어리가 지도 가운데 | 자동 | tests/e2e/round18-fold.test.mjs::T103 |
| T104 | 상자 끌기 | 항목30 | 30% | 상자·이름표 끌기 | 안의 지식이 같은 거리 이동·저장, 배율 유지 | 자동 | tests/e2e/round18-fold.test.mjs::T104 |
| T105 | 대상 이동 | 항목30 | 30·50% | 검색·복습, 창 닫기·복습 끝 | 보이면 배율 유지, 접혔으면 70%, 되돌리지 않음 (필수) | 자동 | tests/e2e/round18-fold.test.mjs::T105 |
| T106 | 찾음 n | 항목31 | 검색 결과 2개가 갑의 하위 | 30·50% | 상자·원에 `찾음 2`, 대상 없는 것 흐림 | 자동 | tests/e2e/round18-fold.test.mjs::T106 |
| T107 | 연결 없음 접힘 | 항목31 | 혼자 14개와 가지 1 | `#lonely` | 40% 아래로 맞춤, 이름표 `찾음 1` 14개, 나머지 흐림 | 자동 | tests/e2e/round18-fold.test.mjs::T107 |
| T108 | 떠올리기 예외 | 항목31·33 | 두 그룹과 연관선 | 떠올리기 중 30% → 끝내기 | 가지의 덩어리는 펼침·합친 선 0, 끝내면 접힘 | 자동 | tests/e2e/round18-fold.test.mjs::T108 |
| T109 | 보이는 것만 선택 | 항목31 | 두 그룹 | 50·30%에서 ⌘A | `2개 선택`, 30%는 선택 줄 없음 | 자동 | tests/e2e/round18-fold.test.mjs::T109 |
| T110 | 선 흐림·진하게 | 항목32 | 연관선 1 | hover·클릭 | 평소 투명도 0.3, 올리거나 창을 연 지식의 선 1 | 자동 | tests/e2e/round18-fold.test.mjs::T110 |
| T111 | 합친 선 | 항목33 | 그룹 사이 선 2·안쪽 선 1 | 100·50·30%, hover | `.merged line` 1·`.count` `2`, 우클릭 메뉴 없음, 올리면 `.strong` (필수) | 자동 | tests/e2e/round18-fold.test.mjs::T111 |
| T112 | 선 모양 | 항목34 | 연관선·그룹 | 100% | 선·연결점 rgb(111,179,217) round, 그룹 테두리는 주황 점선 | 자동 | tests/e2e/round18-fold.test.mjs::T112 |
| T113 | 상위 바꾸기 | T60 대체 | 부모-자식, 다른 지식 | 70%에서 T60 절차 | T60의 기대 결과와 같음 (필수) (특성) | 자동 | tests/e2e/round18-fold.test.mjs::T113 |
| T114 | 후보 제외·취소 | T61 대체 | 뿌리-가지-잎, 형제, 남남 | 70%에서 T61 절차 | T61의 기대 결과와 같음 (필수) (특성) | 자동 | tests/e2e/round18-fold.test.mjs::T114 |
| T115 | 열린 지식 창 갱신 | T62 대체 | 뿌리-자식-손자, 새 상위 | 70%에서 T62 절차 | T62의 기대 결과와 같음 (특성) | 자동 | tests/e2e/round18-fold.test.mjs::T115 |

선택자(항목 22~27): `#reviewStart` `#reviewChoose`(버튼 `5개`·`10개`·`전부 n개`, 마지막에 고른 값 `aria-pressed`) `#review`(`이어서`·`끝내기`·`닫기`) `.react-flow__node.cur`, 지식 창 `#reviewNext` `#titleRow`.

선택자(항목 28~34): `.fold.group[data-group]` `.fold.pill` `.merged line`(`.strong`) `.count` `.react-flow__edge.link`(`.strong`), 원의 `아래 n`·`찾음 n`.

## 제외
- T44: 개선 회차 18 항목 35로 대체(선으로 비친 문답 표시 없앰)
- T60: 개선 회차 18 항목 30으로 대체(40%에서 자식 우클릭 불가, 대체 T113)
- T61: 개선 회차 18 항목 30으로 대체(40%에서 자식 우클릭 불가, 대체 T114)
- T62: 개선 회차 18 항목 30으로 대체(40%에서 자식 우클릭 불가, 대체 T115)
- T17: 개선 회차 9 항목 6으로 대체
- T23: 개선 회차 9 항목 6으로 대체
- T3: 개선 회차 7 항목 6로 대체
- T10: 개선 회차 7 항목 6로 대체
- T14: 개선 회차 7 항목 6로 대체
- T2: 개선 회차 6 항목 2로 대체
- T5: 개선 회차 6 항목 2로 대체
- T12: 개선 회차 6 항목 2로 대체
- T18: 개선 회차 6 항목 10로 대체
- 후보 8: 지식 패널 편집·삭제 버튼 0개 + sqlite3 delete 거부(C8)
- 후보 22: AI 호출 실패(exit 1) 시 채팅 오류 1줄·카드 없음·다시 보내기 가능(C2·C12)
- 후보 25: 관련 지식 없음(relatedIds=[]) 때 "예전에 물은 것" 카드 0개(C9)
- 후보 32: `CLAUDE_BIN=/nonexistent` 때 오류 1줄·창 유지(C12)
- 후보 36: `APP_DB`가 디렉터리일 때 오류 1줄·디렉터리 변화 없음(C7)
- T6: 개선 회차 8 항목 5로 대체
- T13: 개선 회차 8 항목 5로 대체
- T15: 개선 회차 8 항목 5로 대체
- T19: 개선 회차 8 항목 10로 대체
- T21: 개선 회차 8 항목 5로 대체
- T22: 개선 회차 8 항목 5로 대체
- T25: 개선 회차 8 항목 5로 대체
- T26: 개선 회차 8 항목 5로 대체
- T27: 개선 회차 8 항목 5로 대체
- T31: 개선 회차 8 항목 5로 대체
- T1: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T4: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T11: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T16: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T20: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T24: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T28: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T29: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
- T30: 개선 회차 13에서 제외(helpers.mjs가 예전 화면·답 형식 기준이고 `--user-data-dir` 없이 앱을 연다)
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
