# 구현 11
## 시안과 다른 점
- 개선 회차 11: 항목 1~4(글꼴 macOS 기본·굵기 400, 답 아래 줄 순서, 웹 검색 답변, 최근 대화 삭제 메뉴)
## 원인 가설
| 가설 | 확인한 증거(명령 → 출력 요지) | 판정(채택/기각) |
|---|---|---|
| 1. CSS가 Noto Sans KR를 첫 글꼴로 지정 | 앱 실행 후 CDP `CSS.getPlatformFontsForNode` → 최근 대화·답·내 질문 모두 `Noto Sans KR Thin Light` | 채택 |
| 1. 시작 때 번들(dist)이 낡아 CSS 변경이 반영 안 됨 | main.js가 시작할 때마다 `esbuild.buildSync` | 기각 |
| 3. CLI에 사용자 전역 설정이 섞임 | 앱과 같은 인자로 `claude -p` → 반말·ponytail 규칙 적용, 도구 26개. codex·agy도 전역 지침 적용 | 채택 |
| 3. 답변지침.md 내용 때문 | 지침에는 반말·꼬리말 규칙 없음 | 기각 |
- 재확인(1): 같은 측정 → 화면 글꼴 `.SF NS`·`Apple SD Gothic Neo`·`Menlo`(코드)만, 굵기 400
- 재확인(3): 실제 `ai.ask("지금 Electron의 최신 안정 버전은 몇이야?")` → Claude Sonnet·Codex·agy 모두 존댓말, 45.5.0, 저장 정보 해석 성공
- 항목 2·4: 임시 DB로 앱 실행 → 순서 tok·cardBtn·dropBtn, `삭제하기` rgb(255,69,58), 취소 시 유지, 삭제 시 채팅·지식 0, 화면 오류 없음
## 설계와 다른 점
- `talks.clear`, `api.removeChat` 추가. `@fontsource/noto-sans-kr` 의존성 제거
## 남은 문제
- GPT·Claude Opus·Haiku 모델은 실제 호출 안 함
