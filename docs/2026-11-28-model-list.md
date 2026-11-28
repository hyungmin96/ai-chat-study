# 모델 선택 목록 교체 (2026-11-28)

- 목록: GPT-6-Luna(기본, codex `gpt-6-luna`) · Gemini 4 Hydrogen(agy `gemini-4-hydrogen-medium`, 단계는 사용자 선택) · Sonnet · Haiku(claude)
- 제거: Claude Opus, GPT(gpt-5.6-terra), agy 기본 모델. 저장된 옛 선택값은 기본 모델로 바뀐다
- 변경: `src/models.js`, `src/ai.js`(agy `--model`), `README.md`. `app.jsx`의 기존 미commit 기본값 변경은 `MODEL_NAMES[0]`로 되돌림(결과 같음)
- 확인: 네 모델 실제 CLI로 `ai.ask` 성공, 격리한 앱에서 목록·기본값, Gemini 질문→답 확인
- 남음: e2e는 미실행. 기본 모델이 Codex라 가짜 `claude`만 쓰는 테스트는 실제 codex를 호출하며 실패할 것(테스트 파일 수정 안 함).
