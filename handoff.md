# Handoff (2026-11-29, 개선 회차 25 완료)

## 목표
특정 분야의 도메인 학습을 효율적으로 하는 Electron 채팅 + 지식 지도 앱. 개선 회차 25(연결선 굵기·색, 그룹 묶기 자동 정렬 제거, 되돌리기 버튼 삭제)를 마쳤다(`loop next` = done).

## 핵심 로직·결정
- 테스트 수정 `10c1c70`(Sonnet 가짜 CLI 고정) 뒤 잠금 갱신·재리뷰: 27회차 47/54
- `연관 바꾸기` 빈 화면: `7f5f609`에서 지워진 `ERR_MOVE` 정의를 `src/renderer/app.jsx`에 복원. 28회차에서 T115 실행 통과
- T120·T89·T91·T98·T105·T109·T115는 린트 '단언 없음'으로 FAIL이지만 28-review.log에서 실행 통과 → 보류(`docs/loop/overrides.md`)

## 남은 작업
1. [ ] 린트 '단언 없음' 오탐 정리(테스트 파일 또는 `loop` 린트 수정, 사용자 결정 필요)
2. [ ] 아래는 2026-11-26 기록에서 옮김(11-29 존재만 확인): 워크트리 `.claude/worktrees/round15-tdd`와 stash `pre-merge-round16-backup-40344805` 정리(삭제는 확인 후)
3. [ ] 추적 중인 이미지 154개 처리 선택: `git rm --cached` / 기록 재작성+force push(확인 필수)
4. [ ] 회고 `/result-review <경로>`. 대기: 회고 #2 개선안(038~041) 선택, 재개 세션 중복 집계 수정 여부(docs/reports/2026-11-26-result-review.md, 상태 미확인)

## 주의·미해결
- 사용자가 `npm start`로 띄운 앱과 실제 데이터(`~/Library/Application Support/ai-chat-study`)는 건드리지 않는다. 수정은 앱 재시작해야 보임
- 옛 테스트(chat·map·store·cli)는 --user-data-dir 없이 앱을 열어 실행 금지
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- commit 제외: 시크릿, `docs/**/*.log`, png·jpg·jpeg, 의존성·빌드 폴더
- `docs/spec.md`는 최근 개선 회차가 반영돼 있지 않을 수 있음
