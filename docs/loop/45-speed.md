# 연관 추천 속도 재측정 (개선 회차 45-4)

44-5(`docs/loop/44-speed.md`)와 같은 방식이다. 측정 스크립트 `/tmp/rec45/measure.js`는 `/tmp/rec44/measure.js` 사본에 `vec`·`warmvec` 모드만 더했다(프로젝트 밖). 앱의 `src/store`·`src/recall`·`src/ai`(45-1·45-2·45-3 구현 뒤)를 그대로 불러 잰다. 시간은 `performance.now()` 차이(ms).

## 데이터
- 44-5 때 만든 사용자 데이터 사본 `/tmp/rec44/data/`(노드 3개, `recall.json`은 `/tmp/rec44/recall.orig.json`에서 매번 복원)를 그대로 썼다. 모델 폴더는 원본 `~/Library/Application Support/ai-chat-study/models` 심볼릭 링크이고, `FAKE_CLI_DIR=/tmp/rec45/fake`를 주어 `allowRemoteModels=false`(recall.js:32)로 읽기만 했다. 사용자 데이터에 쓰지 않았다.
- claude CLI 2.1.337. 실제 relate 호출 3회(최대 4회 중).

## 명령
```
E=<앱>/node_modules/.bin/electron
FAKE_CLI_DIR=/tmp/rec45/fake ELECTRON_RUN_AS_NODE=1 $E /tmp/rec45/measure.js vec       # 3회, 미리 로딩 없이 첫 벡터 검색
FAKE_CLI_DIR=/tmp/rec45/fake ELECTRON_RUN_AS_NODE=1 $E /tmp/rec45/measure.js warmvec   # 3회, recall.warm() 뒤 첫 벡터 검색
CLAUDE_BIN=/tmp/rec45/wrap.sh FAKE_CLI_DIR=/tmp/rec45/fake ELECTRON_RUN_AS_NODE=1 $E /tmp/rec45/measure.js rec 3   # 실제 CLI 2회(세 번째 노드는 후보 0개)
CLAUDE_BIN=/tmp/rec45/wrap.sh FAKE_CLI_DIR=/tmp/rec45/fake ELECTRON_RUN_AS_NODE=1 $E /tmp/rec45/measure.js rec 1   # 실제 CLI 1회
```
`wrap.sh`는 인자를 `/tmp/rec45/args.txt`에, stream-json을 `/tmp/rec45/stream.jsonl`에 덧붙인 뒤 `claude`를 그대로 부른다. 세 호출 모두 인자에 `--effort low`가 있었다(`grep -o -- '--effort [a-z]*' args.txt` → 3줄 `--effort low`).

## 결과 (44와 나란히)
| 항목 | 44-5 (전) | 45-4 (후) | 비고 |
|---|---|---|---|
| claude CLI Haiku `ai.relate` 중앙값 | 5,723.5 ms | 4,018.5 ms | 전 9,562.2·5,237.6·5,723.5 / 후 5,099.4·4,018.5·3,731.7 |
| `recommend` 전체 (캐시 없음) 중앙값 | 5,726.8 ms | 4,022.1 ms | 후 5,103.1·4,022.1·3,735.1 |
| CLI `duration_ms` / `duration_api_ms` | 4,531 / 4,154 (1회) | 3,542 / 3,350 · 3,038 / 2,652 · 2,753 / 2,400 | 후 3회 모두 기록 |
| 출력 토큰 (usage `output_tokens`) | 700 (1회) | 579 · 431 · 372 | |
| thinking 토큰 (`output_tokens_details.thinking_tokens`) | 506 (1회) | 474 · 315 · 267 | `--effort low`에서도 thinking은 남음 |
| 비용 `total_cost_usd` | $0.00038 (1회) | $0.00073 · $0.00066 · $0.00022 | 앞 두 번은 캐시 읽기 997, 셋째는 3,153 |
| `why` 길이 | 1~2문장 | 한 문장 약 30자 | 예: "기준의 컨텍스트 설계를 데이터 흐름으로 구현한 하위 요소" |
| `recommend` 캐시 있음 | 1.6~1.9 ms | 1.3 · 1.8 ms | |

### 임베딩 모델 미리 로딩 (45-3)
| 항목 | 값 (3회) | 중앙값 |
|---|---|---|
| 미리 로딩 없이 첫 벡터 검색 `find(…, 'vec')` (모델 로딩 포함) | 678.7 · 416.2 · 427.2 ms | 427.2 ms |
| `recall.warm()` (모델 로딩만) | 407.6 · 420.9 · 411.1 ms | 411.1 ms |
| `warm()` 뒤 첫 벡터 검색 | 6.3 · 6.4 · 6.4 ms | 6.4 ms |

44-5의 `pipeline(...)` 로딩 중앙값 382.1 ms와 같은 크기다. 앱에서는 창 로딩이 끝난 뒤(main.js `did-finish-load`) 이 로딩이 백그라운드로 돌아, 첫 임베딩(노트 변경 뒤 추천·벡터 검색)에서 약 0.4 s가 빠진다.

## 해석
- relate 중앙값이 5.7 s → 4.0 s(약 1.7 s, 30%) 줄었다. 출력·thinking 토큰이 줄어든 것과 함께 움직였다. `--effort low`(45-1)와 짧은 why(45-2) 중 어느 쪽 몫인지는 나눠 재지 않아 확인 안 함.
- 표본이 적다(전 3회·usage 1회, 후 3회). 44의 9.6 s 첫 호출 같은 큰 값은 이번에 없었다.
- CLI 기동·종료(프로세스 시간 − `duration_ms`)는 후 1.56·0.98·0.98 s로 44의 약 1.2 s와 비슷하다. 이 부분은 이번 회차가 건드리지 않았다.
