# handoff — ai-chat-study
- 단계: 개선 회차 12 완료(done). tdd·review·tester 생략(사용자 선택). 기록: docs/loop/12-dev.md
- 반영: 작은 글자 12px, 지도 축소 시 글자 11px 하한, 카드·삭제 간격, 경계선 #3a3a3a, 자동 분류 토글(기본 켬), 노드 우클릭 `주제 수정`, 마이크 아이콘
- 확인: 임시 DB·가짜 CLI로 앱 실행 통과. 미확인: 실제 AI의 분류 품질, 저장 실패 표시
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- 테스트: tests/e2e 도우미가 낡음. 미수정, 이번에 실행 안 함
- 커밋: 회차 11·12는 커밋 전
- 회고 #2 완료: docs/reports/2026-11-26-result-review.md. 대기: 적용할 개선안 선택(038~041), 재개 세션 중복 집계(bin/result-review) 수정 여부
- 진행 기록: 회차 12 사용 분석(QA) 완료. 기록: docs/analyst/12-qa.md
