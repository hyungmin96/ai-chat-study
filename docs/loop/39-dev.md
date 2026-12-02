# 구현 39
## 시안과 다른 점
- 없음
## 설계와 다른 점
- 1: AI 분류 지시·placement 검증은 그대로 두고 화면 쪽에서 `mode: new`로 고정(카드의 바꾸기와 relatedIds가 응답을 계속 씀)
- 4: 빈 그룹 정리는 store `sweep`이 모든 되돌릴 수 있는 작업과 채팅 문답 삭제 뒤에 실행(작업 전 노드가 있던 그룹만)
## 남은 문제
- 제거: `#autoSort`, localStorage `autoSort`. 이 스위치를 쓰는 tests/e2e/round13·round14는 수정하지 않았고 실패한다
- 그룹 이름을 바꾸면 트리의 접힘 상태(`treeShut`)는 초기화된다
