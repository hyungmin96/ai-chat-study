# Handoff (2026-11-26, 회차 16 뒤)

## 목표
특정 분야의 도메인 학습을 효율적으로 하는 Electron 채팅 + 지식 지도 앱. `/analyst` 자동 개선 루프 3바퀴(회차 12~15)와 글꼴 확대(회차 16)를 마쳤다(`loop next` = done).

## 핵심 로직·결정
- 회차 16: 글꼴 전부 +2px(`--fs`·`--fs-s` 14px). 자동 분류 토글·모델 콤보·"최근 대화" 제목만 `--fs-keep` 12px. 지도 축소 시 노드 최소 11px는 유지(`far` 문턱 15). 테스트·리뷰·분석 생략, 예시 데이터 앱의 실측만(`docs/loop/17-dev.md`)
- 회차 15: 노드 우클릭 `상위 바꾸기`(`db.setParent`·`api.reparent`, 기존 `reparents` 표), ask `children`으로 새 지식 아래로 모으기, 점검 `헷갈린 것만`
- review: 40/41, T39만 보류(린트 '단언 없음', 회차 13·14와 동일). T70은 한 번 앱 시작 시간 초과 → 재실행 통과
- 회차 15·16은 백그라운드 세션의 격리 때문에 워크트리 `.claude/worktrees/round15-tdd`, 브랜치 `analyst-round15`에서 commit했다. main에는 아직 없다

## 남은 작업 (우선순위 순)
1. [ ] main 반영(사용자 결정). 본 체크아웃에서: `git restore docs/analyst/approved.md docs/loop/state.json handoff.md && git merge --ff-only analyst-round15`. restore가 버리는 것은 이 브랜치에 더 새로운 내용이 있는 3개 파일의 미commit 변경. 먼저 `git status`로 그 사이 새 변경이 없는지 확인
2. [ ] 반영 뒤 워크트리 정리: `git worktree remove .claude/worktrees/round15-tdd`(node_modules 링크 포함, 삭제는 확인 후)
3. [ ] 이미 추적 중인 이미지 154개(`docs/analyst/12-*`, `13-*`, `docs/tester/1-agy`) 처리 선택: `git rm --cached`(과거 기록·origin에는 남음) / 기록 재작성+force push(확인 필수)
4. [ ] 회고 `/result-review <경로>`. 대기: 회고 #2 개선안(038~041) 선택, bin/result-review 재개 세션 중복 집계 수정 여부(docs/reports/2026-11-26-result-review.md)

## 주의·미해결
- 사용자가 `npm start`로 띄운 앱과 실제 데이터(`~/Library/Application Support/ai-chat-study`)는 건드리지 않는다. 새 기능은 main 반영 후 앱 재시작해야 보임
- 옛 테스트(chat·map·store·cli)는 --user-data-dir 없이 앱을 열어 실행 금지
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- commit 제외: 시크릿, `docs/**/*.log`, png·jpg·jpeg, 의존성·빌드 폴더(워크트리의 `node_modules` 링크 포함)
- `~/Desktop/ai-workspace/skills/analyst/SKILL.md` 수정(이미지 제외, §6-4)은 commit 안 함
- 본 체크아웃의 `docs/review/summary.json`·`summary.md` 변경은 이 루프가 만든 것이 아니라 손대지 않음
