# Handoff (2026-12-01 09:05)

## 목표
특정 분야의 도메인 학습을 효율적으로 하는 Electron 채팅 + 지식 지도 앱. 이번 세션은 `/create ai-chat-study`로 개선 회차 34의 리뷰를 마침.

## 핵심 로직·결정
- 회차 34 완료: 37 리뷰 17/24, 실패 7건 모두 예외 처리(`docs/loop/overrides.md`). PASS 아님. tdd·analyst 생략
- T40·T76·T81·T82·T86: 항목 22(지도 5% 시작)와 100% 전제 충돌. 임시 사본에서 배율 100%로 바꾸면 5건 통과(`docs/loop/38-dev.md`)
- T39(검색 본문 확장 뒤 옛 동작 기대), T120(린트 '단언 없음', 실행 통과)
- 리뷰 기록은 commit하지 않음(PASS가 아님)

## 수정한 주요 파일
- `docs/loop/37-review.md`, `docs/loop/38-dev.md`, `docs/loop/overrides.md`, `docs/loop/proxy.md`, `docs/loop/state.json`, `handoff.md` — 리뷰 기록. 앱 코드·테스트 변경 없음

## 남은 작업 (우선순위 순)
1. [ ] 테스트 케이스 정리: `openMap` 5% 시작 반영(T40·T76·T81·T82·T86), T39 기대 변경 또는 제외 (테스트 파일 수정은 사용자 결정)
2. [ ] 5% 배율에서 선 긋기가 사람 손으로도 안 되는지 확인
3. [ ] 회차 34 남은 문제(`docs/loop/37-dev.md`), 회차 33 화면 확인(`docs/loop/36-dev.md`)

아래는 이전 handoff에서 옮긴 항목(이번 세션에서 상태 미확인)
3. [ ] 답변지침 경계 2건 결정(`docs/2026-11-29-answer-guide.md`): 이유가 핵심인 규칙(TCP 3-way 등)도 이유를 뺄지(제안: 임의 약속만 설명 없이) / 항목별 속성이 여러 개인 단순 나열도 표를 뺄지
4. [ ] 실제 질문 확인: TCP 3-way·OSI 7계층(도식), TCP·UDP 차이(표), 예/아니요, 단순 개념, 후속 질문
5. [ ] `src/template-examples.json` 다시 받기(모델 호출 필요)
6. [ ] 모델 비교 측정: `docs/2026-11-29-model-bench.md`(기존 q08 결과는 옛 지침 기준)
7. [ ] 회차 26 화면 확인(`docs/loop/29-dev.md`)
8. [ ] 린트 '단언 없음' 오탐 정리(사용자 결정 필요)
9. [ ] 워크트리 `.claude/worktrees/round15-tdd`, stash `pre-merge-round16-backup-40344805` 정리(삭제는 확인 후)
10. [ ] 추적 중인 이미지 처리: `git rm --cached` / 기록 재작성+force push(확인 필수)
11. [ ] 회고 `/result-review <경로>`, 회고 #2 개선안(038~041) 선택

## 주의·미해결
- `합침 (원리 중심)` 템플릿은 지침보다 우선해 개념 질문에 원리를 요구함
- 답 소제목 `### 함께 알아보면 좋은 내용`은 `src/renderer/md.jsx`가 찾으므로 바꾸지 않음
- 사용자가 띄운 앱과 실제 데이터(`~/Library/Application Support/ai-chat-study`)는 건드리지 않음
- 옛 테스트(chat·map·store·cli)는 `--user-data-dir` 없이 앱을 열어 실행 금지
- 음성 입력 의존: `brew install whisper.cpp` + 앱 데이터의 `models/ggml-large-v3-turbo-q5_0.bin`
- commit 제외: 시크릿, `docs/**/*.log`, 이미지, 의존성·빌드 폴더
- `docs/spec.md`에는 최근 개선 회차가 반영돼 있지 않을 수 있음
