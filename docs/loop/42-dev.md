# 구현 42
## 시안과 다른 점
- 없음 (목업 없는 간단한 수정)
## 설계와 다른 점
- 1: 별도 시스템 창이 아니라 지도 위 `position:fixed` 플로팅 패널(`FloatWin`)로 구현. 오른쪽 패널(`NodePanel`)은 접기 아이콘으로만 열림. 새 노드(draft)는 그대로 오른쪽 패널
- 2: 지식 창 문답 수정은 `NoteForm`·`EditEntry` 삭제, `EditRich`(패널의 `RichField`+`Bubble` 재사용). 질문 글 수정은 없어짐
- 7: `newNote`가 지금 화면 가운데·우클릭 위치에서 시작해 겹치면 보이는 영역 안 랜덤(50회 시도)
## 남은 문제
- 제거: `.nf`·`.fld` CSS와 `ERR_EDIT`, `sessionStorage draft:<id>`. 이 폼을 쓰는 tests/e2e는 수정하지 않았고 실패할 수 있다
- 화면 확인은 하지 않았다(화면 테스트 생략)
