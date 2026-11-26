# 테스트 케이스

근거: docs/spec.md(승인 2026-11-26), docs/pm/brief.html(확정 시안 C), docs/dev/tdd-candidates.md(사용자 선택: 채택 31, 제외 5).
실행: `node --test --test-force-exit "tests/e2e/*.test.mjs"`

seam: 화면은 Playwright `_electron`(`playwright` 라이브러리 + `node:test`), AI는 `CLAUDE_BIN`(가짜 CLI `tests/fixtures/fake-claude.mjs`), 저장소는 `APP_DB`(sqlite3 CLI로 조회). 공용 도우미 `tests/e2e/helpers.mjs`.

| ID | 기능 | 조건 | 시작 상태 | 조작·입력 | 기대 결과(관찰 가능한 값) | 확인(자동/눈) | 테스트 코드 |
|---|---|---|---|---|---|---|---|
| T1 | 빈 지도 안내 (후보 1) | C1 | 빈 `APP_DB` | 앱 실행 → 첫 예시 질문 버튼 클릭 | 지도 가운데 "첫 질문을 해 보세요" 문구와 예시 버튼 정확히 3개가 보이고, 클릭 후 채팅 입력창 값 = 그 버튼 문구 (필수) | 자동 | tests/e2e/chat.test.mjs::T1 |
| T4 | 앱 실행 (후보 14) | C14 | 빈 DB | `_electron.launch`로 `npm start`와 같은 진입점(`electron .`) 실행 | 첫 창 제목 `지식 지도`, 지도 영역과 채팅 입력창(placeholder `무엇이 궁금한가요?`) 보임 (필수) | 자동 | tests/e2e/chat.test.mjs::T4 |
| T7 | 시안 일치 (후보 17) | C17 | 아래 "눈 케이스 절차" T7 | 화면별 앱·brief.html 확정 시안 C를 1280px·375px로 나란히 캡처 | 화면·요소·배치·문구·색·글꼴·간격 차이 0건(승인된 차이 제외) (필수) | 눈 | 없음(절차: 아래 T7) |
| T8 | 디자인 승인 (후보 18) | C18 | T7 캡처 | 리뷰어가 주요 화면 캡처를 사용자에게 보여 줌 | 사용자 승인 기록 1건 (필수) (가정: spec 방식이 사용자 확인이라 `눈`으로 둠, 다른 해석=제외) | 눈 | 없음(절차: 아래 T8) |
| T9 | screens.md 일치 (후보 19) | C19 | 아래 T9 | 각 화면 요소를 screens.md 표와 하나씩 대조·조작 | 빠진 조건·없는 요소·다른 동작 0건 (필수) | 눈 | 없음(절차: 아래 T9) |
| T11 | 질문 보내기 (후보 2) | C2 | 빈 DB, 가짜 CLI(고정 JSON) | `몬스테라 물은 얼마나 자주 줘요?` 입력 → `보내기` | 가짜 CLI의 answer 문구가 채팅 패널 문답 목록에 1번 보인다 | 자동 | tests/e2e/chat.test.mjs::T11 |
| T16 | 예전에 물은 것 (후보 9) | C9 | `몬스테라 물주기` 노드 DB, 가짜 CLI relatedIds=[그 노드] | 질문 보내기 → 카드 클릭 | 카드에 `몬스테라 물주기`, 클릭 후 그 노드가 선택 상태(`.selected`), 지식 패널 제목 = `몬스테라 물주기` | 자동 | tests/e2e/map.test.mjs::T16 |
| T20 | 빈 입력 (후보 21) | C2 | 빈 DB | 입력창 비움(또는 공백만) → `보내기`(클릭·Enter) | 가짜 CLI 호출 0회(기록 파일 없음), 문답 목록 변화 없음 (가정: 버튼 비활성 또는 무시 둘 다 허용, 관찰값만 판정) | 자동 | tests/e2e/chat.test.mjs::T20 |
| T24 | UPDATE 거부 (후보 27) | C8 | 문답 1개 DB | `sqlite3 $APP_DB "update entries set answer='x'"` | 명령 오류(비0 종료), 해당 answer 값 그대로 | 자동 | tests/e2e/store.test.mjs::T24 |
| T28 | 많은 노드 (후보 31) | C13 | 노드 50개 DB | 앱 실행 | 5초 안에 `.react-flow__node` 50개, 채팅 입력창 보임 (가정: 5초는 spec에 없음, 다른 해석=시간 제한 없음) | 자동 | tests/e2e/store.test.mjs::T28 |
| T29 | JSON 아닌 출력 (후보 33) | C12 | 빈 DB, 가짜 CLI stdout `not json` (exit 0) | 질문 보내기 | 채팅 오류 문구 1줄, 저장 제안 카드 없음 | 자동 | tests/e2e/cli.test.mjs::T29 |
| T30 | 필드 누락 (후보 34) | C12 | 빈 DB, 가짜 CLI JSON에 answer만 | 질문 보내기 | 채팅 오류 문구 1줄, 저장 제안 카드 없음, entries 0행 (가정: 일부 누락은 오류, 다른 해석=답만 표시) | 자동 | tests/e2e/cli.test.mjs::T30 |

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
