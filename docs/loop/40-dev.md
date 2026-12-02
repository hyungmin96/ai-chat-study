# 구현 40
## 시안과 다른 점
- 없음
## 설계와 다른 점
- 1: 지도의 저장 위치 바꾸기(`pick`) 흐름과 IPC `relocate`를 renderer·main·preload에서 지웠다. store의 `relocate`는 tests가 직접 쓰므로 남김
- 3: 제목은 사용자 답에 따라 질문 앞 10글자(공백 정리 뒤)
## 남은 문제
- 제거: `.savedAt`, `.moveBtn`, `.cardBtn`, 저장 카드(`SaveCard`), `#pickBar`·`#pickMenu`·`#titleForm`. 실패하면 문구만 보이고 카드로 다시 저장할 수 없다(질문을 다시 보냄)
- tests/e2e의 저장 카드·바꾸기·자동 분류 케이스는 수정하지 않아 실패한다
