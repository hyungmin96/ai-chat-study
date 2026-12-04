# 구현 48
## 시안과 다른 점
- 개선 회차 43: 항목 1~6(지도 연관 추천 카드 `#recCard`, 자동 시작·설정 스위치, 0.8·코사인+0.2·Jaccard, Haiku 검증, 진행 바·취소, 도구줄 [연관추천], 패널 안 Recs 제거)
## 설계와 다른 점
- `ai.run`·`call`·`relate`에 `signal`(AbortSignal)을 더해 `spawn({ signal })`로 CLI 자식 프로세스를 끝낸다. main.js는 진행 중 AbortController 하나를 두고 새 `recommend`가 오면 이전 것을 abort, `cancelRec` IPC로도 abort한다(preload `cancelRec`).
- `recall.recommend(id, signal)`: 후보 점수 = 0.8·cos + 0.2·Jaccard, recs에 `cos`·`jac`도 저장. 취소되면 recs는 저장하지 않고 임베딩(vecs)은 refresh에서 이미 저장된다.
- 패널 안 `Recs`를 지도 안 `RecCard`로 옮김. NodePanel의 `onHint` 대신 `onBorn`(첫 생성 때 자동 시작).
- `#recCard` z-index 19, `#layoutPanel`·`.sheet` z-index 20: 더블클릭으로 여는 플로팅 작은 창(`.fwin`, z 7부터 올라감)이 카드·설정 스위치를 덮고, 카드가 같은 자리의 설정·필터·범례 창을 덮어서.
## 남은 문제
- 테스트 불일치 T136·T137·T139·T140·T141·T143: 테스트는 노드 더블클릭이 오른쪽 고정 패널(`#pbtn`·`#pwindow`가 있는 `aside.panel`)을 연다고 가정하지만, 지금 앱(개선 38-1·41-2)은 더블클릭이 960×600 플로팅 작은 창(`.fwin`)을 지도 위에 연다. 그래서 두 번째 더블클릭이 `.fwin`에 가로막히고(T136·T137·T139·T143, `.fwin` subtree intercepts pointer events), T140은 `aside.panel`이 `.fwin`(x 313·w 958)이라 위치 판정이 실패, T141은 `aside.panel [aria-label=제목]`이 2개(작은 창+새 노드 패널). approved 항목 4 "(지금처럼 패널도 열림)"대로 작은 창을 유지했다.
- T138: 추천 간선이 수평(세 노드가 같은 y, path `M18.3,0L429.7,0`)이라 `<g>` 높이 0 → Playwright가 hidden으로 본다. 진단 실행으로 확인한 배치 우연이며 코드 결함 아님.
- 좁은 창(760px 이하)에서 패널이 지도 위 오른쪽에 겹칠 때 카드 위치는 확인 안 함.

## 바퀴 2 (개선 회차 43 항목 7)
### 시안과 다른 점
- 개선 회차 43: 항목 7(카드 폭 = min(280px, 지도 폭 − 28px), 위치 그대로)
### 설계와 다른 점
- `src/renderer/app.css` `#recCard`에 `max-width:calc(100% - 28px)`만 더함(`#map`이 기준 상자라 패널 접기·펴기·창 크기 변경을 CSS가 바로 따라감, JS 없음)
### 남은 문제
- 없음
