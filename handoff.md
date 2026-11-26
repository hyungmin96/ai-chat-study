# handoff — ai-chat-study
- 단계: 개선 회차 10 완료(done). tdd·review·tester 생략(사용자 선택). 기록: docs/loop/10-dev.md
- 반영: 항목 1~5, 7~10. 항목 6은 재현 안 돼 수정 없이 닫음(사용자 선택). 다시 남으면 지운 순서를 받아 재현
- 음성 입력 의존: `brew install whisper.cpp`(설치함) + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`(받음)
- 미확인: 실제 마이크·사람 목소리, 답변지침.md 적용한 실제 AI 답, 마이크 첫 접근 때 응답 없던 현상 원인, 회차 9의 실제 마우스 오른쪽 끌기
- 테스트: tests/e2e 도우미가 예전 화면(카드 자동 표시)·예전 답 형식 기준이라 낡음. 미수정
- 커밋: 회차 3~10 모두 커밋 전
