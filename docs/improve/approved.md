## 개선 회차 48
출처: 사용자 update
루프: 회차 48 진행 중
| 번호 | 구분 | 기대 동작 | 영향 화면/기능 | 이유 |
|---|---|---|---|---|
| 1 | 수정 | 채팅으로 만든 지식(.md) 저장 위치(vault)를 `~/Documents/base_data/wiki`로 바꾼다. 개발·설치본 실행 모두 같다. `APP_VAULT`·`APP_DB` 지정 시 동작은 그대로다. 기존 wiki 파일도 지식으로 읽고 양방향 동기화한다 | vault 동기화 전체 (main.js:29-33, src/vault.js rootFor) | 앞으로 wiki에서 관리하려고 |
| 2 | 수정 | 저장 위치가 base_data/wiki일 때 앱은 최상위 `index.md`를 쓰지 않는다(사용자 wiki 색인 보존) | src/vault.js:371-372 | 사용자 wiki 색인을 앱이 덮어쓰지 않게 |
| 3 | 수정 | 옛 경로 `~/Documents/ai-chat-study`와 자동 이사 코드(`adopt`)를 지운다 | main.js:31-33, src/vault.js:441-458 | 옛 색인 위치를 더 쓰지 않음 |
| 4 | 수정 | 기존 폴더 `~/Documents/ai-chat-study/`, `<앱>/knowledge/`는 내용을 옮기지 않고 삭제한다(메인이 사용자 확인 후 실행, 구현 위임 대상 아님) | 파일 시스템 | 옛 색인 위치 정리 |
| 5 | 개선 | 지도에서 지식을 열면 떠 있는 창 하나 안의 탭으로 연다. 이미 열린 지식은 그 탭으로 간다. 탭은 파일 아이콘·제목·✕로 닫기. 배경색·큰 굵은 제목·제목 아래 구분선은 daily-memo(public/index.html) 디자인과 같게. 창은 끌어 옮길 수 있다 | 지도 지식 창(src/renderer/app.jsx floatNode·wins, panel.jsx, app.css .panel.float) | 창이 겹겹이 쌓여 내용이 가려져 보기 불편함 |
| 6 | 개선 | ⌘W를 누르면 지금 탭을 닫는다(앱 창은 닫지 않는다). 마지막 탭을 닫으면 탭 창도 닫힌다 | 지식 탭 창, 키 처리 | 탭을 키보드로 빨리 닫으려고 |
| 7 | 개선 | 본문의 `카테고리: …`, `갱신: …` 줄을 해시태그 모양 태그로 바꿔 그 자리에서 가로로 나란히 보인다(저장 내용은 그대로) | 지식 본문 표시(md.jsx) | 메타 정보가 본문처럼 보여 구분이 안 됨 |
| 8 | 수정 | base_data/wiki에는 md만 둔다. 지식은 base-data-sync 주제 폴더 `업무/`·`기술/`·`자료/`·`성향/` 중 하나에 저장하고(앱 그룹 = 이 네 폴더), 폴더는 답을 받을 때 메타 JSON에 분류를 더해 AI가 정한다(추가 호출 없음). `.trash/`·`_images/`는 `~/Documents/base_data_sys/ai-chat-study/` 아래로 옮긴다. 네 폴더 밖에 있는 기존 지식(지금 wiki/wiki/ 19개·최상위 2개)은 앱 시작 때 Haiku 한 번 호출로 묶어 분류해 옮긴다. index.md·색인은 앱이 만들지 않고 base-data-sync가 만든다 | vault 저장·그룹(src/vault.js, main.js), 답 메타(src/ai.js) | wiki를 base-data-sync 규칙(spec.md:20,26,68)으로 관리하려고 |
결정: 기존 base_data/wiki 글(id 없음)도 앱이 가져와 .trash로 옮기고 앱 형식으로 다시 써도 된다(사용자 확인 2026-12-16)
결정: 주제 폴더의 id 없는 md(base-data-sync 주제 페이지 포함)도 앱이 가져와 다시 쓴다. 그 뒤 base-data-sync가 그 페이지를 갱신하지 않는 것을 알고 정함(사용자 확인 2026-12-16)
목업: docs/pm/mockup-48.html 승인 (2026-12-16)
목업: docs/pm/mockup-48-2.html 승인 (2026-12-16, 항목 5~7)
구현: 대기
