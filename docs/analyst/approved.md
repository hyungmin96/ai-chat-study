## 개선 회차 13
출처: analyst
| 번호 | 수준 | 구분 | 기대 동작(추천안) | 영향 화면/기능 | 재현·근거 |
|---|---|---|---|---|---|
| 1 | 상 | 개선필요 | ask 출력 JSON에 `"knowledge": true\|false`를 추가하고 프롬프트에 "퀴즈 요청·채점·답 제출·잡담이면 false"를 지시. false면 자동 분류가 켜져 있어도 `api.save`를 하지 않고, 답 아래 '카드로 저장' 버튼으로 수동 저장 가능, '예전에 물은 것' 카드는 그대로. 테스트: 가짜 CLI가 knowledge:false를 주면 노드·문답 수 변화 없음 + `.cardBtn` 활성. knowledge가 없으면 true | 채팅 자동 저장, 지식 지도·지식 창 | `docs/analyst/12-opus/17-quiz-saved.png` |
| 2 | 중 | 개선필요 | ask 프롬프트의 기존 지식 목록에 지식별 문답 질문(최근 5개)을 함께 넣고, mode 규칙을 "기존 지식의 하위 개념이거나 조건·시점이 다른 상황이면 branch(새 제목), 같은 질문의 보충·재질문만 append"로 바꾼다. 테스트: 가짜 CLI가 받은 프롬프트에 기존 문답의 질문 문자열과 새 규칙 문장이 들어 있음 | 자동 분류·저장 카드 제안·지식 지도 | `docs/analyst/12-opus/09-map.png` |
| 3 | 중 | 신규기능 | 지도 위 검색 입력(`#mapSearch`). 입력하면 제목·질문·답에 그 말이 든 지식 노드에 강조(`.hit`), 나머지는 흐리게. Enter면 첫 결과를 가운데로 옮기고 지식 창을 연다. 비우면 원래대로. 덧붙인 문답 본문도 찾도록 main에 `search(text)` IPC(지식 id 목록 반환) | 지식 지도 | `docs/analyst/12-qa/07-knowledge-map-opened.png` |
| 4 | 중 | 신규기능 | 지식 창 머리에 '점검' 토글(`#kpQuiz`, aria-pressed). 켜면 모든 문답의 답(`.a`)을 숨기고 질문만 보이며, 문답마다 '답 보기'를 누르면 그 답만 펼침. 끄면 모두 펼침. AI 호출 없음 | 지식 창 | `docs/analyst/12-opus/12-detail-top.png` |
