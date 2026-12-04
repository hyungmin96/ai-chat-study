# 구현 47
## 시안과 다른 점
- 개선 회차 42: 항목 6 깜빡임 주기 1.2s(목업 1.6s, 사용자 승인 "깜빡임만 더 빠르게")
## 원인 가설
| 가설 | 확인한 증거(명령 → 출력 요지) | 판정(채택/기각) |
|---|---|---|
| 1. 상하위 선 끝이 홈 있는 화살촉 안으로 들어가고 둥근 끝이 튀어나온다 | app.jsx:414(수정 전) cut=7u, 화살촉 밑변까지 19×(10.8/19)u=10.8u, HEAD 홈(-3)은 꼭짓점에서 약 7.4u → 선 끝이 삼각형 몸통 안. app.css:237 stroke-linecap:round | 채택(코드 기하, 렌더 확인 안 함) |
| 2-a. 대립 선 시작점이 점 중심이 아니다: DotEdge가 핸들 'c'(Position.Top) 측정값을 쓴다 | node_modules/@xyflow/system/src/utils/edges/positions.ts:90-91 Top 핸들은 `y = 핸들 상자 위쪽`. app.css:232 선 긋기 중(`.map[data-linking]:not([data-pending])`) 위 핸들이 점 전체(top:0, height:100%)가 됨. store.ts:568-572 핸들 위치는 노드 크기가 바뀔 때만 다시 잰다. app.css:270 점 크기는 배율 변수(--ds·--want·--low)에 따름 → 선 긋기 중 배율이 바뀌면 그 노드의 핸들이 "점 윗변"으로 저장되고 선 긋기가 끝나도 크기가 안 바뀌어 남음 | 채택(코드 경로, 실제 좌표 측정은 안 함: 화면 테스트 생략 회차) |
| 2-b. cutLine이 대립 선만 다르게 자른다 | app.jsx cutLine: vs는 cut=0, 양 끝을 a.r·b.r만큼 중심 방향으로 자름 → 입력 좌표가 중심이면 목업 후와 같음 | 기각 |
- 고친 것: DotEdge가 sourceX/Y 대신 `useInternalNode`의 위치+크기/2(점 중심)를 쓴다(PullLine app.jsx:460과 같은 방식). 모든 종류의 선에 같이 적용된다. 고친 뒤 재현: 확인 안 함(앱 실행 금지 회차).
## 설계와 다른 점
- 새 모듈 src/recall.js: 노드 벡터 색인(본문 해시가 바뀐 노드만 다시 임베딩)·추천 캐시·무시 쌍·검색(find). 저장은 userData의 recall.json, 모델은 userData/models.
- src/ai.js에 relate 추가(기존 run으로 Sonnet 구독 CLI 호출).
- src/vault.js: rootFor 세 번째 인자를 기본 폴더로 바꿈, adopt(복사→목록·sha256 검증→원본 삭제, 실패 시 복사본만 지우고 원본 유지) 추가.
- IPC 추가: find, recommend, ignoreRec.
## 남은 문제
- 화면·실제 AI·실제 모델 내려받기 확인 안 함(회차 지시). recall.js는 가짜 모델·가짜 relate로 /tmp에서 자가 점검만 함.
- 배포 앱(app.isPackaged)은 vault를 예전 위치(문서/ai-chat-study)에 둔다: 앱 번들 안 knowledge/는 install-app의 rm -rf로 지워지기 때문. proxy.md 참고.
- knowledge/는 .gitignore에 없다: 개인 지식 md가 git에 올라갈 수 있다.
- 첫 임베딩 때 모델 약 135MB(측정: model_quantized.onnx 118,308,185B + tokenizer.json 17,082,730B) 내려받기, 노드가 많으면 첫 색인이 오래 걸릴 수 있음(측정 안 함).
