# 50 구현 · 개선 회차 43 · 테스트 싱크 정리

- 사용자 결정(2026-12-05): 낡은 테스트를 approved.md 최신 회차 기준으로 전부 정리, 지워진 기능 테스트는 삭제, 일부 단언만 해당하면 그 단언만 삭제, 테스트 이름·설명도 지금 동작에 맞춤, 앱 버그도 수정, spec.md 갱신
- 테스트: helpers.mjs·chat·map·cli·store 재작성, round13·14·15·18*·43 정리, round18-review.test.mjs 삭제. 케이스별 판정과 근거는 docs/loop/proxy.md 끝과 docs/dev/test-cases.md
- 앱: src/ai.js 프롬프트를 situation·relatedIds만 남김(approved.md:1041 회차 36-2), main.js·src/renderer/app.jsx·src/chats.js의 placement 정리
- 문서: docs/spec.md 회차 43 기준 현행화(변경 이력 절 추가)
- 확인: `node --test --test-force-exit tests/e2e/*.test.mjs` → tests 79, pass 79, fail 0
- 잠금: 49 리뷰가 '테스트가 tdd 이후 바뀜'으로 FAIL → `loop tdd-lock --unlock`으로 갱신
