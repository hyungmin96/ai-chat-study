# 테스트 케이스

근거: docs/spec.md(승인 2026-11-26), docs/pm/brief.html(확정 시안 C), docs/dev/tdd-candidates.md(사용자 선택: 채택 31, 제외 5).
실행: `node --test --test-force-exit tests/e2e/round13.test.mjs`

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
이전 회차의 자동 케이스는 `## 제외`로 옮겼고 위 `실행:` 명령은 이 파일만 돌린다(이전 테스트 파일은 `--user-data-dir` 없이 앱을 열어 실행하지 않는다).

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T32 | 점검용 문답 저장 제외 | 항목1 | 지식 1개, 자동 분류 켬, 가짜 CLI `knowledge:false`(append·new 각 1회, relatedIds=[그 지식]) | 질문 2번 보내기 | 노드 1·문답 1 그대로, 두 답의 `.cardBtn` 활성(`aria-label="카드로 저장"`), `#log .old`에 `예전에 물은 것`+`몬스테라 물주기`, 오류 0줄 (필수) | 자동 | tests/e2e/round13.test.mjs::T32 |
| T33 | 수동 저장 | 항목1 | 빈 DB, `knowledge:false` | 답의 `.cardBtn` → 카드 `저장` | 누르기 전 0·0, 누른 뒤 노드 1·문답 1(제목 `퀴즈 지식`), 버튼 `저장됨` 비활성 | 자동 | tests/e2e/round13.test.mjs::T33 |
| T34 | 프롬프트 지시 | 항목1 | 빈 DB | 질문 보내기 | CLI가 받은 프롬프트에 `"knowledge"`와 `퀴즈 요청·채점·답 제출·잡담이면 false` (필수) | 자동 | tests/e2e/round13.test.mjs::T34 |
| T35 | 저장 유지 | 항목1 | 빈 DB, 자동 분류 켬 | `knowledge:true` 답 1회, 필드 없는 답 1회 | 노드 2·문답 2, 두 답 모두 `저장됨` (특성) | 자동 | tests/e2e/round13.test.mjs::T35 |
| T36 | 분류 프롬프트 | 항목2 | 지식 2개(문답 2개·1개) | 질문 보내기 | 지식 줄 `id<TAB>제목` 유지, 기존 질문 3개 모두 포함, `기존 지식의 하위 개념이거나 조건·시점이 다른 상황이면 branch(새 제목), 같은 질문의 보충·재질문만 append` 포함, `같은 주제의 추가 문답이면 append` 없음 (필수) | 자동 | tests/e2e/round13.test.mjs::T36 |
| T37 | 최근 5개 | 항목2 | 문답 2개 지식(먼저 생성), 문답 7개 지식 | 질문 보내기 | 프롬프트의 기존 질문 = 7개 지식의 3~7번과 2개 지식의 1·2번뿐 (가정: 5개 제한은 지식마다, 다른 해석=전체 5개) | 자동 | tests/e2e/round13.test.mjs::T37 |
| T38 | 지식 없음 | 항목2 | 빈 DB | 질문 보내기 | 프롬프트에 `(없음)`과 새 규칙 문장, 답 1건 저장 | 자동 | tests/e2e/round13.test.mjs::T38 |
| T39 | 지도 검색 강조 | 항목3 | 지식 3개(하나는 덧붙임 있음), 지도 열림 | `#mapSearch`에 제목·질문·답·덧붙인 질문·덧붙인 답의 말, 2건 맞는 말, 비우기 | 맞는 노드만 `.hit`(불투명도 1), 나머지 불투명도<1. 비우면 `.hit` 0개·모두 불투명도 1 (필수) | 자동 | tests/e2e/round13.test.mjs::T39 |
| T40 | Enter | 항목3 | 같은 DB, `느` 입력(2건) | Enter | 첫 결과 `김치 발효`가 지도 가운데(오차 5px 미만), 지식 창 1개가 열리고 `#kpTitle`=`김치 발효` (가정: 첫 결과=생성 순서가 가장 앞, 다른 해석=다른 정렬) | 자동 | tests/e2e/round13.test.mjs::T40 |
| T41 | 검색 0건 | 항목3 | 같은 DB | 없는 말 입력 → Enter → 비우기 | `.hit` 0개·모두 흐림, Enter 뒤 새 창 없음·지도 transform 그대로, 비우면 원래대로 (가정: 0건이면 모두 흐림, 다른 해석=원래대로) | 자동 | tests/e2e/round13.test.mjs::T41 |
| T42 | search IPC | 항목3 | 지식 4개 | `window.api.search(text)` 호출, 지식 삭제 후 재호출 | 지식 id 배열: 중복 없음, `%`는 그 글자가 든 지식만, `_`·SQL 조각·빈 값·공백·undefined·숫자·10만 자는 `[]`, 지운 지식 제외 (가정: 잘못된 값은 `[]`, 다른 해석=오류) | 자동 | tests/e2e/round13.test.mjs::T42 |
| T43 | 점검 토글 | 항목4 | 문답 3개 지식, 지식 창 | `#kpQuiz`(문구 `점검`) 켜기 → 둘째 `답 보기` → 끄기 | 처음 `aria-pressed=false`·답 3개. 켜면 true·답 0개·질문 3개·`답 보기` 3개. 누르면 둘째 답만 보임. 끄면 답 3개·`답 보기` 0개. CLI 호출 0회 (필수) | 자동 | tests/e2e/round13.test.mjs::T43 |
| T44 | 비친 문답·다시 켜기 | 항목4 | 문답 3개 지식 + 선으로 비친 문답 1개 | 켜기 → 비친 문답 `답 보기` → 끄기 → 켜기 | 켜면 4개 답 모두 숨김, 누른 답만 보임, 다시 켜면 답 0개·`답 보기` 4개 (가정: 펼침 상태는 남기지 않음, 다른 해석=유지) | 자동 | tests/e2e/round13.test.mjs::T44 |

선택자·계약(/implement는 같은 이름으로 구현):
- 자동 분류 `#autoSort`, 답의 저장 버튼 `.cardBtn`, 카드 `.card`, 예전에 물은 것 `#log .old`.
- 지도 검색 `#mapSearch`(지도가 열려 있을 때 지도 위), 강조 클래스 `.react-flow__node.hit`, 흐림은 `.node`부터 `.react-flow`까지의 CSS `opacity` 곱이 1 미만. preload `window.api.search(text)` → 지식 id 배열.
- 지식 창 `#kpQuiz`(button, `aria-pressed`), 문답 `#kpList > li`의 `.q`·`.a`, 문답마다 버튼 이름 정확히 `답 보기`. 숨긴 답은 렌더하지 않거나 `display:none`/`visibility:hidden`.
- 가짜 CLI: 기존 fixture의 `raw`로 `{"type":"result","is_error":false,"result":"답\n<<<META>>>\n{...}"}`를 준다.

## 제외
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
