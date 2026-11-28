# 구현 28
## 시안과 다른 점
- 없음
## 원인 가설
| 가설 | 확인한 증거(명령 → 출력 요지) | 판정(채택/기각) |
|---|---|---|
| `ERR_MOVE` 정의가 없어 `#reparentForm`을 그릴 때 렌더러가 죽는다 | `node /tmp/errmove.JJUoqw/repro.mjs`(임시 APP_DB·userData) → `form: 0 rootChildren: 0 pageerror: ["ERR_MOVE is not defined"]`. `git log -S'ERR_MOVE' -p -- src` → `7f5f609`에서 정의 줄 삭제 | 채택 |
| 우클릭 메뉴 항목이 비활성이거나 이름·선택자가 바뀌어 창이 열리지 않는다 | 같은 재현 → `menu item: 연관 바꾸기 enabled: true`, 클릭 직후 pageerror 발생 | 기각 |
| T115는 린트 '단언 없음' 오탐일 뿐이다 | `27-review.log` → `not ok 52 - T115`, `locator('#reparentForm')` 대기 TimeoutError | 기각 |

- 수정 후 같은 재현: `form: 1 rootChildren: 1 pageerror: []`, `새 상위`를 골라 `바꾸기` 후 창 닫힘, pageerror 없음
## 남은 문제
- 렌더러의 다른 선언 누락: 없음. `node /tmp/errmove.JJUoqw/undef.cjs`(esbuild `define`은 선언 없는 참조만 바꾸는 성질 이용, 대조 코드의 누락 4건 검출) → 수정 전 JS·브라우저 내장 외에는 `ERR_MOVE` 1건, 수정 후 0건
- T120·T89·T91·T98·T105·T109: 린트 '단언 없음' 오탐(`proxy.md` 테스트 불일치), 고치지 않음
