# ai-chat-study — 지식 지도 채팅

생활 속에서 모르는 것이 생기면 AI 채팅으로 묻고, 그 문답이 **지식 지도(마인드맵)** 로 쌓이는 개인 학습 데스크톱 앱(Electron).

같은 주제라도 상황(환경)에 따라 답이 달라질 수 있다. 이 앱은 문답마다 상황 라벨을 붙여 덧붙여 쌓고, 두 지식을 골라 나란히 비교하며 **왜 다른지** 설명을 받게 한다.

- 지킬 것: 예전 지식은 사라지지 않는다(덮어쓰기·삭제 없음, 덧붙이기만). 지도가 화면의 주인공.
- 양보한 것: 지도 배치는 자동 트리 정렬(끌어 놓은 위치 저장 안 함). 검색·백업 등 편의 기능은 나중.

## 현재 상태 (2026-11-26)
- 명세 승인(`docs/spec.md`) → 구현 회차 1 → 리뷰 → tester 1회차(agy) → 개선 회차 2까지 완료. 개발 루프 상태는 `done`.
- 자동 테스트 27개(E2E·CLI·store) 통과. 회차 2 개선 4건은 임시 스크립트로 한 번 확인했고, 테스트 파일로는 아직 남기지 않았다.
- 다음 할 일: 추가 수정이 있는지 확인하고, 없으면 `/result-review`로 회고한다.

## 기능
| 기능 | 설명 |
|---|---|
| AI 채팅 | 오른쪽 패널에서 질문하면 `claude -p`로 답을 받는다. 입력창은 자동 높이 textarea(Enter 전송, Shift+Enter 줄바꿈, 한글 조합 중 Enter 무시). 빈 입력이면 안내 문구가 뜬다 |
| 저장 제안 카드 | 답과 함께 붙일 곳(새 주제 / 기존 지식 아래 새 가지 / 기존 지식에 덧붙임)과 상황 라벨을 제안받는다. 확정·수정해 저장하거나 "저장 안 함"을 고른다(저장 안 한 문답은 앱을 닫으면 사라진다) |
| 예전에 물은 것 | 비슷한 기존 지식이 있으면 카드로 보여 주고, 누르면 해당 지식 패널을 연다 |
| 지식 지도 | React Flow 자동 트리 배치. 노드에 제목과 마지막 상황 꼬리표를 표시하고, 확대(0.4~2배)·이동이 된다 |
| 지식 패널(타임라인) | 노드를 누르면 지도 왼쪽에 첫 답부터 덧붙은 문답까지 날짜·상황과 함께 세로로 펼친다 |
| 비교 | 노드 2개를 Shift+클릭하거나 지식 패널의 `다른 지식과 비교`를 누른 뒤 다른 노드를 누른다. 좌우 비교 화면 아래에 AI가 "차이점과 이유"를 설명한다 |
| 빈 지도 안내 | 지식이 없으면 "첫 질문을 해 보세요"와 예시 질문 3개를 보여 준다 |
| 좁은 창 대응 | 760px 이하에서는 100vh 세로 배치로 바뀌어 입력창이 스크롤 없이 보인다 |

## 구조
```
main.js              Electron 메인: 시작 시 esbuild로 화면 번들(dist/), IPC(listMap·getTimeline·save·ask·compare)
preload.js           window.api 브리지
src/
  ai.js              ask(question, nodes) / compare(a, b): `claude -p --output-format json` 하위 프로세스,
                     환경에서 ANTHROPIC_API_KEY 제거(구독 인증 사용), JSON 파싱·오류 문구
  store.js           better-sqlite3, 표 nodes·entries, UPDATE·DELETE를 막는 트리거(추가 전용)
  renderer/          index.html, app.jsx(React 19 + @xyflow/react), app.css
tests/
  e2e/               chat·map·store·cli 테스트 (Playwright `_electron`, node:test)
  fixtures/          fake-claude.mjs: CLAUDE_BIN으로 바꿔 끼우는 가짜 CLI
docs/
  spec.md            승인된 명세(목적·동작 목표·설계·용어)
  screens.md         화면 요소·선택자·호출·케이스 표(구현 기준, 회차 02)
  decisions.md       결정·기각안
  pm/                기획(목적, 질문, 토론 agy·codex, 시안 선택)
  dev/               tdd 케이스 / loop/ 회차별 구현·리뷰 기록 / tester/ 사용성 검사 / review/·reports/ 회고
handoff.md           다음 세션 인계
```

데이터 흐름: 질문 1번에 AI 호출 1회로 답·상황 라벨 제안·붙일 곳 제안·비슷한 기존 지식을 함께 받는다(기존 노드 제목 목록을 같이 보낸다). 비교 설명은 따로 1회 호출한다.

## 실행
요구: Node.js, 로그인된 Claude Code CLI(`claude`).
```bash
npm install        # postinstall이 better-sqlite3를 Electron용으로 다시 빌드
npm start          # electron . (시작할 때마다 화면을 dist/로 번들)
npm test           # node --test tests/e2e/*.test.mjs
```
| 환경변수 | 용도 |
|---|---|
| `APP_DB` | DB 파일 경로. 기본값은 Electron userData의 `knowledge.db` |
| `CLAUDE_BIN` | claude CLI 경로. 테스트는 `tests/fixtures/fake-claude.mjs`로 바꾼다 |

## 알려진 한계
- 배포용 빌드 단계가 없다. 개발 실행 전용이라 시작할 때마다 번들한다.
- 지도 검색·백업·노드 위치 저장은 없다(명세에서 양보).
- 회차 2 개선(비교 버튼, textarea, 좁은 창, 빈 입력 안내)에는 자동 테스트가 없다.
