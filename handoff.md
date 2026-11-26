# handoff — ai-chat-study
- 단계: 개선 회차 14 구현·리뷰 완료(27 PASS, T39 보류), analyst 14 진행 중. analyst 자동 개선 3회 중 2회 사용
- 반영(14): 물결표 취소선 버그, 분류에 상위 id, 지식 창 `하위 가지 포함`, 점검 `알았어`·`헷갈려`(표 grades), 저장 위치 글. 기록: docs/loop/14-dev.md (13: docs/loop/13-dev.md)
- 확인: tests/e2e/round13·14.test.mjs(가짜 CLI). T39는 린트 '단언 없음'으로 보류(docs/loop/proxy.md). 미확인: 실제 AI의 분류 판정
- spec.md의 `C10·C11 삭제` 두 줄 제거(dev gate 형식 오류, 같은 내용은 81행)
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- 테스트: 이전 자동 케이스 9개는 `## 제외`(옛 테스트는 --user-data-dir 없이 앱을 열어 실행 금지)
- 커밋: 1cd0f8a(11·12), 5d15b1d(13). 회차 14는 analyst 14 summary 뒤 commit
- 회고 #2 완료: docs/reports/2026-11-26-result-review.md. 대기: 적용할 개선안 선택(038~041), 재개 세션 중복 집계(bin/result-review) 수정 여부
- 진행 기록: analyst 14 qa 완료 (docs/analyst/14-qa.md 작성, 사이드바 클릭 가림 및 비교/점검 개선점 4건 도출)
