# Handoff (2026-11-29, 개선 회차 26 완료)

## 목표
특정 분야의 도메인 학습을 효율적으로 하는 Electron 채팅 + 지식 지도 앱. 개선 회차 26(연결선·노드 표시, 그룹 삭제, 트리 다중선택)을 마쳤다(`loop next` = done).

## 핵심 로직·결정
- 구현 commit `8c4dfd3 [update 26]`, tdd·analyst 생략(간단한 수정)
- 29회차 리뷰 47/54. T120·T89·T91·T98·T105·T109·T115는 린트 '단언 없음'으로 FAIL이지만 29-review.log에서 실행 통과 → 보류(`docs/loop/overrides.md`)
- 보류로 완료된 것이라 PASS는 아님. 29회차 기록은 사용자 요청으로 commit·push
- 제외 케이스 T101이 29회차에 새로 실패. 추정 원인: 헷갈림 표시가 box-shadow에서 점선 outline으로 바뀜(회차 26 항목 5)
- `node --test` 전체는 92개 중 35개 실패, 35개 모두 `test-cases.md`의 `## 제외` 케이스

## 남은 작업
1. [ ] 회차 26 화면 확인(29-dev.md: 빌드와 저장소 자체 점검만)
2. [ ] 린트 '단언 없음' 오탐 정리(테스트 파일 또는 `loop` 린트 수정, 사용자 결정 필요)
3. [ ] 아래는 2026-11-26 기록에서 옮김(11-29 존재만 확인): 워크트리 `.claude/worktrees/round15-tdd`와 stash `pre-merge-round16-backup-40344805` 정리(삭제는 확인 후)
4. [ ] 추적 중인 이미지 154개 처리 선택: `git rm --cached` / 기록 재작성+force push(확인 필수)
5. [ ] 회고 `/result-review <경로>`. 대기: 회고 #2 개선안(038~041) 선택, 재개 세션 중복 집계 수정 여부(docs/reports/2026-11-26-result-review.md, 상태 미확인)

## 주의·미해결
- 사용자가 `npm start`로 띄운 앱과 실제 데이터(`~/Library/Application Support/ai-chat-study`)는 건드리지 않는다. 수정은 앱 재시작해야 보임
- 옛 테스트(chat·map·store·cli)는 --user-data-dir 없이 앱을 열어 실행 금지
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- commit 제외: 시크릿, `docs/**/*.log`, png·jpg·jpeg, 의존성·빌드 폴더
- `docs/spec.md`는 최근 개선 회차가 반영돼 있지 않을 수 있음
