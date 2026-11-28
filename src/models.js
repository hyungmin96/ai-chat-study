// 화면의 모델 이름 → [CLI, 모델 인자]. 모델 이름은 여기서만 바꾼다.
module.exports = {
  'GPT-6-Luna': ['codex', 'gpt-6-luna'], // 첫 항목이 기본 모델
  'Gemini 4 Hydrogen': ['agy', 'gemini-4-hydrogen-medium'],
  Sonnet: ['claude', 'sonnet'],
  Haiku: ['claude', 'haiku'],
};
