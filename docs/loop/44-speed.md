# 연관 추천 속도 측정 (개선 회차 44-5)

앱 코드는 바꾸지 않았다. 측정 스크립트 `/tmp/rec44/measure.js`(프로젝트 밖)가 앱의 `src/store`·`src/recall`·`src/ai`를 그대로 불러 잰다. `notes()`는 recall.js:40-43과 같은 코드를 스크립트에 옮겨 쟀고, 모델 로딩은 recall.js:30-35와 같은 옵션(`Xenova/multilingual-e5-small`, `dtype: 'q8'`)으로 쟀다. 시간은 `performance.now()` 차이(ms).

## 데이터
- 사용자 데이터: `~/Library/Application Support/ai-chat-study/`의 `knowledge.db`·`recall.json`을 `/tmp/rec44/data/`로 복사해 그 사본에서만 측정(원본은 읽기만). 모델 폴더 `models/`(725MB)는 복사하지 않고 심볼릭 링크로 읽음(`allowRemoteModels=false`).
  - 현재 노드 3개(`select count(*) from current_nodes` → 3, 삭제 기록 240), 본문 길이 중앙값 3,050자·최대 3,625자. `recall.json`에 벡터 3개가 이미 있음.
- 규모 비교용: 개발 더미 `~/.ai-chat-study-dummy/knowledge.db` 사본(`/tmp/rec44/dummy/`), 노드 259개, 본문 중앙값 74자. CLI 호출 없음.

## 명령
```
E=<앱>/node_modules/.bin/electron
ELECTRON_RUN_AS_NODE=1 $E /tmp/rec44/measure.js parts      # 3회 실행(프로세스마다 콜드 로딩)
ELECTRON_RUN_AS_NODE=1 $E /tmp/rec44/measure.js refresh    # 3회 실행
ELECTRON_RUN_AS_NODE=1 $E /tmp/rec44/measure.js rec 3      # 실제 claude CLI 2회 호출(세 번째 노드는 후보 0개라 호출 없음)
CLAUDE_BIN=/tmp/rec44/wrap.sh ELECTRON_RUN_AS_NODE=1 $E /tmp/rec44/measure.js rec 1   # 실제 CLI 1회, stream-json을 저장해 CLI 내부 시간 확인
DATA=/tmp/rec44/dummy ELECTRON_RUN_AS_NODE=1 $E /tmp/rec44/measure.js parts           # 더미 259개
```
`rec`는 사본 `recall.json`의 `recs`(캐시된 추천)를 비우고 `ai.relate`를 시간 재는 래퍼로 바꾼 뒤 `recall.recommend(id)`를 부른다. 실제 claude CLI 호출은 모두 3회.

## 결과 (사용자 데이터 사본, 노드 3개)
| 단계 | 중앙값 | 최댓값 | 표본 수 | 비고 |
|---|---|---|---|---|
| 노드 목록 읽기 `notes()` (listMap + getTimeline) | 0.7 ms | 2.4 ms | 30 (10회×3프로세스) | |
| `@huggingface/transformers` require | 48.8 ms | 170.6 ms | 3 | 첫 프로세스가 170.6 |
| 임베딩 모델 로딩 `pipeline(...)` | 382.1 ms | 513.9 ms | 3 | 513.9 · 382.1 · 355.4 |
| 노드 1개 임베딩 (3천 자대, 2,000자에서 자름) | 52.8 ms | 69.0 ms | 9 (3노드×3) | |
| `refresh()` 벡터가 모두 최신일 때 (첫 호출) | 1.6 ms | 1.6 ms | 3 | 모델을 로딩하지 않음 |
| `refresh()` 이어서 다시 | 0.7 ms | 1.1 ms | 30 | |
| claude CLI Haiku `ai.relate` | 5,723.5 ms | 9,562.2 ms | 3 | 9,562.2 · 5,237.6 · 5,723.5 |
| `recommend` 전체 (캐시 없음) | 5,726.8 ms | 9,566.1 ms | 3 | relate 외 나머지 3.3~4.6 ms |
| `recommend` 전체 (`recs` 캐시 있음) | 1.6~1.9 ms | | 2 | CLI 호출 없음 |

### CLI 호출 1회 내부 (세 번째 호출, stream-json `result` 이벤트)
- 프로세스 시작~종료 5,723.5 ms 중 CLI가 보고한 `duration_ms` 4,531, `duration_api_ms` 4,154 → CLI 기동·종료 약 1.2 s(5,723.5 − 4,531), CLI 안 API 밖 약 0.4 s.
- `usage`: 출력 토큰 700 중 `thinking_tokens` 506, 입력 캐시 읽기 3,145, 비용 $0.00038.

### 규모 비교 (더미 259개, 1회)
- `notes()` 중앙값 53.6 ms(10회), 모델 로딩 413.7 ms, 노드당 임베딩 중앙값 4.8 ms·최대 18.7 ms, 259개 전체 임베딩 합 1,289 ms(본문이 짧음).

## 해석
- 지금 체감 시간의 거의 전부는 claude CLI Haiku 호출이다(전체 5.7~9.6 s 중 relate 외 나머지는 5 ms 미만).
- 임베딩 모델 로딩(0.36~0.51 s)과 임베딩 갱신(노드당 약 50 ms)은 노트가 바뀌었을 때만 든다. 벡터가 최신이면 `refresh()`는 2 ms 안쪽.
- 같은 노드를 다시 추천하면 `recs` 캐시로 2 ms 안쪽.

## 개선 후보 (구현하지 않음, 사용자가 정한다)
1. Haiku 사고(thinking) 끄기 또는 줄이기: 출력 700토큰 중 506이 thinking(위 usage). 출력 시간이 API 4.15 s의 큰 몫으로 보이나 비율은 확인 안 함. CLI에서 끄는 옵션 존재 여부는 확인 안 함.
2. 응답 필드 줄이기: `why` 1~2문장·최대 3개를 더 짧게 하면 출력 토큰이 준다(ai.js:158 프롬프트). 효과 크기는 확인 안 함.
3. CLI 기동 비용 약 1.2 s: 프로세스 시작~`duration_ms` 차이. `--safe-mode`·`--tools` 외 기동을 줄이는 옵션이 있는지는 확인 안 함. API 직접 호출은 구독 CLI 사용 방침과 맞는지 사용자 결정이 필요.
4. 미리 계산: 노드 저장·추천 카드를 열기 전에 `recs`를 백그라운드로 채우면 누를 때는 캐시(2 ms)가 된다. 대신 노드마다 CLI 호출이 늘어 비용·호출 수가 커진다.
5. 임베딩 모델 미리 로딩: 앱 시작 직후 `pipeline`을 띄우면 첫 갱신 때 0.4~0.5 s를 숨길 수 있다. 지금 데이터(노드 3개, 벡터 최신)에서는 효과가 작다.
6. 표본이 적다(CLI 3회, 노드 3개). 9.6 s 한 번이 첫 호출이라 콜드 영향인지는 확인 안 함.
