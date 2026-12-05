# 구현 53
## 시안과 다른 점
- 개선 회차 46: 항목 1~8 (목업 없음, 확정 조건대로)
## 설계와 다른 점
- 노드 hover 요약: `NodeToolbar` 대신 `createPortal`로 `.react-flow` 좌측 상단 `.tip`에 그린다(항목 3)
- `ai.ask` 반환에 `title`(20자 이하, 없으면 '') 추가, 자동 저장 제목은 `r.title || 질문 앞 20자`(항목 8)
- `recall.recommend`: `MIN_SCORE = 0.9` 미만 후보는 relate 전에, 저장된 recs는 반환 때 뺀다(항목 6)
## 남은 문제
- 항목 6 영향: round43 T130~T148(T133 제외) 중 T145 빼고 17개 FAIL. `node --test tests/e2e/round43.test.mjs` → pass 1 fail 18(T133 포함). 임계값만 -Infinity로 바꿔 `--test-name-pattern='T13[0458]'` 재실행 → pass 4 fail 0, 0.9로 되돌림. 테스트 시드의 후보 점수가 0.9 미만이라 `후보 0건`이 되는 것이 원인. 테스트 수정·제외 여부는 사용자 결정 필요
