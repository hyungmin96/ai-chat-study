# 모델 속도·품질 비교

앱의 `ai.ask`를 그대로 불러 19개 조합 × 10문항을 잰다. `src/`는 바꾸지 않는다.

```bash
node bench/check.js                                  # 호출 없는 자체 점검
node bench/run.js                                    # 남은 호출만 실행(성공·형식 오류·시간 초과는 건너뜀)
node bench/run.js --only claude_,gemini --q q01,q02  # 일부만
node bench/judge.js                                  # AI 채점(문항당 1회, 기본 claude-opus-5-5, JUDGE_MODEL로 변경, --force 재채점)
node bench/report.js && open bench/results/report.html
```

- 처음부터 다시 재려면 `bench/results/`를 지운다.
- 조합은 `config.js`, 문항과 채점 기준은 `questions.js`에서 고친다. 문항을 고치면 그 문항의 결과 파일을 지운다.
- 첨부 이미지는 `images/*.svg`가 원본이고 jpg는 `run.js`가 만든다.

## 측정 조건
- Fable 5.2는 Pro 계정에서 `credits_required`로 거절돼 뺐다(2026-11-29).
- 지식 목록·이전 문답은 비우고, 템플릿은 기본이다. 실제 앱은 이 둘이 쌓일수록 느려진다.
- 웹 검색은 앱과 같이 켠다.
- CLI 기동 시간을 포함한다. 서로 다른 CLI 3개는 동시에, 한 CLI 안에서는 차례로 호출한다. 문항마다 조합 순서는 섞는다.
- `첫 글자`는 화면에 글이 처음 보이는 시각이다. codex는 완성 후 한 번에 보내 전체 시간과 거의 같다.
- `저장 형식 오류`는 답은 왔지만 앱이 저장 정보를 해석하지 못해 앱에서는 실패하는 경우다.
- agy의 Claude·GPT-OSS는 effort를 고르지 않는다.
- 조합당 문항 1회라 시간 편차가 크다. 최종 후보는 `results/`를 따로 보관한 뒤 반복해서 잰다.

## AI 채점의 한계
- 채점 모델도 후보에 들어 있어 같은 계열에 유리할 수 있다.
- 도식은 SVG 코드만 읽는다. 겹침·잘림은 `report.html`에서 직접 본다.
- 정답 기준 중 q05(근정전)·q03(얼룩)·q07(금리)은 계산 문항보다 판단 여지가 크다.
