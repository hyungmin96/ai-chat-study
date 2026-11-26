# 구현 09
## 시안과 다른 점
- 개선 회차 9: 항목 1~12(docs/tester/approved.md 회차 9)
## 설계와 다른 점
- `ai.run`이 문자열 대신 `{ final, tokens }`를 돌려준다. 대화 파일에 `tokens`를 함께 남긴다
- 문답 하나 삭제: `chats.drop(id, at)` + IPC `removeTurn`
- 오른쪽 끌기 선택은 React Flow 영역 선택(왼쪽 버튼 전용) 대신 직접 구현
- 제거: 비교(`ai.compare`, IPC `compare`·`compareFrom`, `#cmp`·`#cmpBtn`·`#kpCmp`), 순서 변경(`store.order`, IPC `order`), 노드 hover 삭제 버튼 `.del`
## 남은 문제
- 노드 삭제는 마우스 우클릭만 된다(hover 버튼 제거로 키보드 경로 없음)
- 순서 변경 기능이 없어져 겹친 노드는 끌어서 떼야 한다(저장된 기존 순서는 유지)
- 토큰 합은 CLI 값 그대로라 CLI 자체 지시문 때문에 짧은 질문도 1만 이상이 나온다. agy는 `total_tokens`를 쓰며 캐시분 포함 여부 미확인
- 기존 e2e의 비교 케이스(T3·T6·T17·T23 코드)는 테스트 파일에 남아 있어 실패한다(제외 대상, 파일 미수정)
- 실제 마우스·트랙패드의 오른쪽 끌기와 모니터 눈 확인은 미확인. 앱 안에서 실제 CLI로 질문하는 것은 미확인(출력 형식만 CLI 3개로 확인)
