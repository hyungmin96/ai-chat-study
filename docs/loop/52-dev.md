# 구현 52
## 시안과 다른 점
- 개선 회차 45: 45-2는 목업(근거 `.why` 제거)과 달리 사용자 확정대로 why를 한 문장(40자 안쪽)으로 받고 카드에서 한 줄로 보이며 넘치면 …로 자른다(approved.md 회차 45 `목업:` 줄)
- 개선 회차 45: 45-5는 목업 없이 사용자 말로 확정(연관선 이름이 노드 제목과 겹치면 선을 따라 비켜 두고, 자리가 없을 때만 숨김)
## 설계와 다른 점
- src/ai.js `run`·`CLI.claude`에 마지막 인자 `effort`를 더했다. relate만 `'low'`를 넘기고 ask는 넘기지 않아 인자가 그대로다
- src/recall.js 모델 로딩을 `load`로 떼고 `warm`(=load)으로 내보냈다. main.js가 창 `did-finish-load` 뒤 한 번 부르고 실패는 콘솔에만 남긴다(다음 embed 때 다시 시도)
- src/renderer/app.jsx `cutLine`이 `ux`·`uy`·`gap`을 더 돌려주고, `.edgeName`이 `data-ux`·`data-uy`·`data-room`(보이는 선 길이 절반)을 가진다. `Covered`가 겹치면 6px씩 양쪽으로 선을 따라 옮겨(`--sx`·`--sy`) 첫 빈자리에 두고, 없으면 `data-covered`
## 남은 문제
- 45-5 비킨 이름이 다른 연관선 이름·노드 점(원)과 겹치는지는 검사하지 않는다(기존 검사 대상인 노드 제목만 본다). 화면 확인 안 함(화면 테스트 생략 회차)
- 45-4 측정: docs/loop/45-speed.md
