---
id: 15172742-83a6-42b8-a65c-6a994959c128
연관:
  - 컨텍스트 파이프라인 전달 [[컨텍스트 파이프라인]]
  - 컨텍스트 설계 역량 [[AI활용역량 발전방]]
---
# 제공(serving

<!-- q:252 -->
제공(serving): 검색(RAG)이나 메모리 형태로 모델·에이전트에 필요한 만큼만 넘깁니다.

이 내용에 대해 좀 더 자세히 알려줘
<!-- a:252 -->
**결론:** 제공(serving) 단계의 핵심은 모델이 지금 추론하는 단계에 꼭 필요한 최소한의 고가치 정보만 골라 넣는 것입니다. 이를 위해 검색(RAG)은 필요한 시점에 가져오고 관련성이 낮은 조각은 걸러내며, 메모리는 기간과 접근 패턴에 따라 계층을 나눠 관리합니다. 정보를 많이 넣을수록 좋다는 생각은 틀렸습니다. 과하게 넣으면 지연 시간과 비용이 늘고 오히려 추론과 답변 품질이 떨어질 수 있습니다.

## 1. 왜 "필요한 만큼만"인가

- **과적재(overstuffing)의 문제:** 컨텍스트 창을 크게 채우면 추론 지연과 비용이 늘어납니다.
- **과소 제공의 문제:** 반대로 근거가 부족하면 추론이 약해지고 환각이 생깁니다. 그래서 목표는 "많이"가 아니라 "충분하면서 적게"입니다.
- **설계 질문:** 모델이 지금 이 추론 단계를 잘 수행하려면 어떤 정보가 가장 중요한가를 매 단계 묻습니다 ([InfoQ](https://infoq.com/articles/agentic-ai-context-memory-knowledge)).

## 2. 검색(RAG) 형태의 제공

1. **필요할 때 가져오기:** 시작 시점에 모든 문서를 넣지 않고, 질문이나 작업 단계에 따라 검색합니다.
2. **청크 설계:** 고정 길이로 자르면 문맥이 끊기기 쉬우므로 문단이나 의미 단위로 나눕니다.
3. **상위 k개의 필터링:** 검색 결과를 그대로 상위 k개로 넣지 말고, 재순위화(re-ranking)와 관련도 임계값을 적용합니다. 그렇지 않으면 정작 중요한 근거가 밀려납니다 ([AWS](https://docs.aws.amazon.com/wellarchitected/latest/agentic-ai-lens/agentperf03.html)).
4. **요약과 가지치기:** 긴 자료는 요약하거나 불필요한 부분을 잘라 넣습니다. 오래된 도구 출력이나 중간 결과는 제거합니다.
5. **출처와 버전 표시:** 조각마다 출처, 날짜, 버전을 붙여야 근거 추적과 최신성 점검이 가능합니다 (앞서 본 거버넌스 항목과 연결됩니다).
6. **중복 검색 캐싱:** 같은 검색을 반복하지 않도록 결과를 캐싱하는 것도 비용을 줄이는 방법입니다.

## 3. 메모리 형태의 제공

메모리는 보통 계층으로 나눕니다.

| 계층 | 담는 내용 | 특징 |
|---|---|---|
| 작업 메모리 | 현재 대화와 단계의 임시 상태 | 세션이 끝나면 버리거나 요약 |
| 세션 메모리 | 이번 작업에서 쌓인 결정과 요약 | 짧은 주기로 읽고 씀 |
| 장기 메모리 | 사용자 선호, 과거 결정 | 의미 검색으로 필요한 것만 조회 |

- **접근 패턴별 저장소 분리:** 세션 읽기와 장기 의미 검색을 같은 백엔드에 두면 서로 경합합니다. 용도에 맞는 저장소를 나눕니다 ([AWS](https://docs.aws.amazon.com/wellarchitected/latest/agentic-ai-lens/agentperf03.html)).
- **민감정보 제외:** 장기 메모리에는 기록 기준을 정하고 민감정보는 저장하지 않습니다.
- **오래된 기억 갱신:** 사용자 선호가 바뀌면 이전 기억을 덮어쓰거나 폐기하는 규칙이 필요합니다.

## 4. 에이전트 환경에서의 주의점

- **컨텍스트 과부하(overflow)와 오염(poisoning):** 잘못된 정보나 오래된 중간 결과가 섞이면 이후 판단 전체가 흔들립니다 ([Elastic](https://www.elastic.co/search-labs/blog/agentic-memory-management-elasticsearch)).
- **에이전트별 격리:** 여러 에이전트가 협업할 때 각자 필요한 컨텍스트만 주고 작업 메모를 분리하면 성능이 나아질 수 있다는 연구가 있습니다 ([LogRocket](https://blog.logrocket.com/llm-context-problem/)).
- **검증 단계:** 제공 전에 권한(누가 볼 수 있는가)과 최신성을 확인하는 단계를 파이프라인에 넣습니다.

## 5. 점검 체크리스트

- 이 단계에서 모델이 꼭 알아야 하는 정보는 무엇인가?
- 검색 결과는 재순위화나 임계값으로 걸러졌는가?
- 각 조각에 출처와 날짜가 있는가?
- 메모리에 민감정보나 낡은 정보가 남아 있지 않은가?
- 같은 정보가 중복으로 들어가지 않는가?
- 토큰 사용량과 응답 품질을 측정하고 있는가?

참고로 위 수치나 기법은 벤더 자료와 블로그 중심입니다. 한 연구(VLDB 2026 워크숍 논문)는 단계형 파이프라인으로 토큰 사용량을 31% 줄였지만 캐시 적중률이 낮아지는 대가가 있다고 보고했습니다. 이는 한 논문의 결과이므로 일반 원칙으로 보기는 어렵습니다 ([VLDB](https://www.vldb.org/2026/Workshops/VLDB-Workshops-2026/DATAI-ADS/ADS26_12.pdf)).

Sources:
- [AWS: Memory, context, and RAG optimization](https://docs.aws.amazon.com/wellarchitected/latest/agentic-ai-lens/agentperf03.html)
- [InfoQ: Agentic AI context memory knowledge](https://infoq.com/articles/agentic-ai-context-memory-knowledge)
- [Elastic: Agentic memory management](https://www.elastic.co/search-labs/blog/agentic-memory-management-elasticsearch)
- [LogRocket: LLM context problem](https://blog.logrocket.com/llm-context-problem/)
- [VLDB 2026 Workshop: ADS26_12](https://www.vldb.org/2026/Workshops/VLDB-Workshops-2026/DATAI-ADS/ADS26_12.pdf)
