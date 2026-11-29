# HANDOFF (2026-11-29, 회차 28, from Claude)

## 목표
`/update ai-chat-study` 단독 호출(개선 회차 28) 8개 항목을 구현·확인받고 종료·커밋·push.

## 결정 사항
- 확정 조건 원본: `docs/analyst/approved.md` 끝 `## 개선 회차 28` (뒤집지 말 것)
- 승인 목업: `docs/pm/mockup-28.html`, 움직임은 `docs/pm/mockup-28-2.html`이 우선. 점 겹침 B(일찍 접기), 놓은 뒤 제자리 복귀, 연관 노드 따라오기 없음
- 생략: tdd·review·analyst(사용자 지시). 화면 테스트는 생략 아님. T109는 `## 제외`로 이동
- 구현은 서브에이전트에 위임, 완료 알림 받음. approved.md `구현: 완료`, `차단:` 줄 없음. 보고 내용·동작은 main이 아직 확인 못 함

## 관련 파일
- `src/renderer/app.jsx`, `src/renderer/app.css`: 항목 1·3~7
- `scripts/dummy.js`: 항목 2 / `scripts/urlmap.js`(신규), `scripts/notion.js`: 항목 8
- `docs/loop/31-dev.md`(신규): 구현·화면 테스트 기록
- `.gitignore`, `README.md`, `docs/screens.md`, `docs/dev/test-cases.md`, `docs/loop/state.json`, `docs/loop/proxy.md`: 수정됨(미커밋)

## 남은 일
- [ ] `docs/loop/31-dev.md`에서 남은 문제·차단, 배치 화면 테스트 결과, URL 매핑 확실/후보/없음 개수 확인
- [x] 매핑표 확인·실제 DB 반영(30개, 사용자 승인, 후보 2개 포함)
- [ ] 3줄 이내 보고(B안은 두 점이 가까우면 그룹이 더 일찍 접힘도 알리기) 후 AskUserQuestion `개선 단계를 끝낼까?`(`종료 승인`/`계속 개선`)
- [ ] 종료 승인 시 `~/.claude/skills/create/stages/update.md` §4: `루프:` 줄 갱신 → `~/.claude/skills/create/bin/loop dev-done .` → `[update 28]` commit·push(`stages/git.md`) → `loop next`

## 완료 판정
- `grep -n '^구현:' docs/analyst/approved.md | tail -1` → `구현: 완료`
- `~/.claude/skills/create/bin/loop status .` → 개선 28, 종료 처리 뒤 완료

## 금지·주의
- 매핑표 확인 전 실제 DB(`~/Library/Application Support/ai-chat-study`) 쓰기 금지. `url-map-28.csv`는 커밋 제외
- `tests/` 수정 금지, 코드 주석 금지, 커밋 요청에는 테스트 없이 커밋만
- 앱 확인은 임시 DB·임시 `--user-data-dir`·숨긴 창. 삭제·force push는 확인 후

## 진행 기록
- 2026-11-29 20:47 Claude: 실제 DB에 URL 30개 반영(백업 `knowledge.db.bak-20261129114712186`) / 사용자 `계속 개선` 선택, 추가 요청 대기
- 2026-11-29 20:43 Claude: 31-dev.md·매핑표(확실 28/후보 2/없음 122)·추가 주석·번들 빌드 확인 / 실제 DB 반영과 종료 승인은 사용자 답 대기

---

# Handoff (2026-11-29 19:07)

## 목표
특정 분야의 도메인 학습을 효율적으로 하는 Electron 채팅 + 지식 지도 앱. 이번 세션은 `answer-rule.md`(질문마다 `ai.ask`에 보내는 규칙) 검토·개선.

## 핵심 로직·결정
- 답변지침 결정은 `docs/2026-11-29-answer-guide.md`
  - 도식: 주고받는 흐름, 분기·순환, 계층·포함 구조. 한 줄 절차는 번호 목록
  - 표: 대상 2개 이상을 기준 2개 이상으로 비교할 때. 단순 나열은 표·도식 없음(사용자 요청은 예외)
  - 장단점·팁: 첫 답·이어 묻는 답 모두, 모르면 잘못 이해하거나 쓰게 되는 것만 2개 이하
  - 항상 원리·규칙·이유 설명. 이미 정해진 값·약속·규칙은 그 규칙·개념만
  - 비교·계산 형식 추가, 틀린 전제 정정, 절 이름 `후속 질문`, 후속 질문 4개 유지
- 답 소제목 `### 함께 알아보면 좋은 내용`은 `src/renderer/md.jsx`가 찾으므로 바꾸지 않는다
- 이전 회차: 개선 회차 26 구현 `8c4dfd3`. 29회차 리뷰 47/54, 린트 '단언 없음' 건은 보류(`docs/loop/overrides.md`), PASS 아님. 제외 케이스 T101 새 실패(추정: 점선 outline 변경)

## 수정한 주요 파일
- `answer-rule.md` — 위 규칙 반영(미커밋)
- `docs/2026-11-29-answer-guide.md` — 결정·진행 기록(신규)

## 남은 작업 (우선순위 순)
1. [ ] 답변지침 경계 2건 결정(사용자 답 대기)
   - "정해진 규칙": TCP 3-way처럼 이유가 핵심인 규칙도 이유를 뺄지. 제안: 임의 약속(단위·문법·코드 번호)만 설명 없이
   - "단순 나열": 항목마다 속성이 여러 개(상태 코드·이름·뜻)여도 표를 뺄지
2. [ ] 실제 질문 확인: TCP 3-way·OSI 7계층(도식), TCP·UDP 차이(표), 예/아니요, 단순 개념(도식·팁 과다), 후속 질문에 답하기
3. [ ] `src/template-examples.json` 다시 받기(모델 호출 필요), 답변지침 커밋
4. [ ] 모델 비교 측정: `docs/2026-11-29-model-bench.md`(본 측정 171회, 채점, 선정). 기존 q08 결과는 옛 지침 기준
5. [ ] 회차 27 개발분 미커밋: 상태는 `docs/loop/27-dev.md`의 `남은 문제`, `docs/loop/state.json`(iter 29, status dev). 이번 세션은 확인만 하고 손대지 않음
6. [ ] 회차 26 화면 확인(29-dev.md: 빌드와 저장소 자체 점검만)
7. [ ] 린트 '단언 없음' 오탐 정리(사용자 결정 필요)
8. [ ] 워크트리 `.claude/worktrees/round15-tdd`와 stash `pre-merge-round16-backup-40344805` 정리(삭제는 확인 후)
9. [ ] 추적 중인 이미지 154개 처리 선택: `git rm --cached` / 기록 재작성+force push(확인 필수)
10. [ ] 회고 `/result-review <경로>`. 대기: 회고 #2 개선안(038~041) 선택, 재개 세션 중복 집계 수정 여부(docs/reports/2026-11-26-result-review.md, 상태 미확인)

## 주의·미해결
- 작업 트리에 이번 세션과 무관한 미커밋 변경이 많다(main.js, src 등). 커밋할 때 섞지 않는다
- `합침 (원리 중심)` 템플릿은 지침보다 우선해 개념 질문에 원리를 요구한다
- 사용자가 `npm start`로 띄운 앱과 실제 데이터(`~/Library/Application Support/ai-chat-study`)는 건드리지 않는다. 수정은 앱 재시작해야 보임(답변지침은 다음 질문부터 적용)
- 옛 테스트(chat·map·store·cli)는 --user-data-dir 없이 앱을 열어 실행 금지
- `node --test` 전체는 회차 26 기준 92개 중 35개 실패(모두 `test-cases.md`의 `## 제외`)
- 음성 입력 의존: `brew install whisper.cpp` + `~/Library/Application Support/ai-chat-study/models/ggml-large-v3-turbo-q5_0.bin`
- commit 제외: 시크릿, `docs/**/*.log`, png·jpg·jpeg, 의존성·빌드 폴더
- `docs/spec.md`는 최근 개선 회차가 반영돼 있지 않을 수 있음
