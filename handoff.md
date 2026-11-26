# handoff — ai-chat-study
- 단계: 개선 회차 13 구현·리뷰 완료(12 PASS, T39 보류), analyst 13 진행 중(codex·agy 실행 → opus 종합 → commit → 자동 반영). analyst 자동 개선 3회 중 1회 사용
- 반영(13): 점검용 문답 자동 저장 제외(`knowledge`), 하위 개념은 새 가지로 분류, 지도 검색, 지식 창 `점검` 토글. 기록: docs/loop/13-dev.md
- 확인: tests/e2e/round13.test.mjs(가짜 CLI). T39 단독 실행 통과(린트 '단언 없음'으로 보류, docs/loop/proxy.md). 미확인: 실제 AI의 knowledge·branch 판정
- spec.md의 `C10·C11 삭제` 두 줄 제거(dev gate 형식 오류, 같은 내용은 81행)
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- 테스트: 이전 자동 케이스 9개는 `## 제외`(옛 테스트는 --user-data-dir 없이 앱을 열어 실행 금지)
- 커밋: 1cd0f8a(회차 11·12·분석 12). 회차 13은 analyst 13 summary 뒤 commit
- 회고 #2 완료: docs/reports/2026-11-26-result-review.md. 대기: 적용할 개선안 선택(038~041), 재개 세션 중복 집계(bin/result-review) 수정 여부

## 진행 기록
- 2026-11-26 analyst 13 senior: 임시 데이터로 온라인 결제·정산 시나리오 7개와 복습 퀴즈를 사용하고, 지도·재실행 후 보존·비교 시도를 기록함(docs/analyst/13-senior.md).
- 2026-11-26 analyst 13 qa: 결제·정산 7문답 학습 및 지도 검증 완료. 점검 문답 자동저장 제외·지도 검색 확인, 대화 복원 시 참조 링크 누락 버그 등 기록(docs/analyst/13-qa.md).
