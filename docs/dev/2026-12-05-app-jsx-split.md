# app.jsx 분리 (2026-12-05)

## 한 일
`src/renderer/app.jsx`에서 `App()` 밖에 있던 선언을 파일 9개로 옮겼다. 코드 내용은 바꾸지 않았다(옮기기와 import/export 추가만).

| 파일 | 줄 | 담은 것 |
|---|---|---|
| `app.jsx` | 1,524 (전 3,249) | import, `App()`, `createRoot` |
| `shared.jsx` | 53 | 상수·아이콘·`useStored` |
| `graph.js` | 337 | 배치·그래프 계산 |
| `canvas.jsx` | 266 | 그래프 화면 부품 |
| `widgets.jsx` | 127 | 작은 화면 부품 |
| `entries.jsx` | 85 | 문답 항목 |
| `fields.jsx` | 207 | 노드 문서 편집 |
| `dialogs.jsx` | 228 | 대화상자·팝업 |
| `panel.jsx` | 331 | `NodePage`·`NodePanel` |
| `tree.jsx` | 94 | 트리·채팅 설정 |

## 확인
- 줄 대조: `HEAD`의 app.jsx와 새 파일 10개를 import·빈 줄 빼고 `export ` 접두를 떼어 비교, 3,161줄 = 3,161줄(한쪽에만 있는 줄 0).
- 번들: `main.js`와 같은 esbuild 옵션으로 오류 0·경고 0.
- e2e(`tests/e2e/round*.test.mjs`, 63개): 통과 52, 실패 11.
  - 실패 11건은 round13의 T33, round43의 T138~T144·T146~T148.
  - 분리 전 복사본(app.jsx가 `HEAD`와 같음)에서 round13·round43을 돌려도 같은 11건이 실패한다. 분리로 새로 생긴 실패 없음.
  - 분리 전 복사본에서 T35가 한 번 실패(`#q` 5초 대기 초과)했고 다시 돌리니 통과. 원인 미확인.
- `chat`·`cli`·`map`·`store` 테스트는 `npm test` 대상이 아니라 돌리지 않았다.

## 남은 것
- 기존 실패 11건의 원인은 조사하지 않았다. round43 10건은 건당 약 60초씩 대기하다 실패해 `npm test`가 10분을 넘긴다.
- `App()` 내부(1,500줄·107KB) 분해는 하지 않았다.
