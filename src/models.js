// 화면의 모델 이름 → [CLI, 모델 인자]. 모델 이름은 여기서만 바꾼다.
module.exports = {
  'Claude Sonnet': ['claude', 'sonnet'],
  'Claude Haiku': ['claude', 'haiku'],
  'Claude Opus': ['claude', 'opus'],
  Codex: ['codex', 'gpt-6-luna'],
  GPT: ['codex', 'gpt-5.6-terra'],
  agy: ['agy'], // agy 기본 모델
};
