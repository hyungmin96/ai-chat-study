// AI: 고른 모델의 구독 CLI(claude·codex·agy) 하위 프로세스. API 키는 환경에서 뺀다.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MODELS = require('./models');
const TEMPLATES = require('./templates');

const KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'];
const GUIDE = path.join(__dirname, '..', '답변지침.md');
const META = '<<<META>>>'; // 답 본문과 저장 정보(JSON)의 경계

// 사용량 항목의 합. 사용량이 없으면 undefined(토큰 표시 안 함)
const sum = (u, ...keys) => u && keys.reduce((n, k) => n + (u[k] || 0), 0);

// CLI별 [실행 파일, 인자, stdout 한 줄(JSON) → { delta: 이어지는 글 } | { final: 답 전체 } | { tokens: 소모 토큰 합 } | { fail } | 무시]
const CLI = {
  // system(답변 지침 등 매번 같은 부분)은 system prompt로 보내 캐시를 다시 쓴다
  claude: (prompt, m, system) => [process.env.CLAUDE_BIN || 'claude', ['-p', prompt, '--system-prompt', system, '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', m,
    // 사용자의 CLAUDE.md·hook·plugin이 답에 섞이지 않게 끄고, 도구는 웹 검색만 준다
    '--safe-mode', '--tools', 'WebSearch', '--allowedTools', 'WebSearch'], (o) => {
    if (o.type === 'result') return o.is_error ? { fail: true } : { final: o.result, tokens: sum(o.usage, 'input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens') };
    const d = o.type === 'stream_event' && o.event.delta;
    return d && d.type === 'text_delta' ? { delta: d.text } : null;
  }],
  // codex는 글자 단위가 아니라 완성된 답을 한 번에 보낸다
  codex: (prompt, m) => [process.env.CODEX_BIN || 'codex', ['exec', '-s', 'read-only', '--skip-git-repo-check', '--ephemeral', '--json', '--ignore-user-config', '-c', 'web_search="live"', '-m', m, prompt], (o) => {
    if (o.type === 'turn.completed') return { tokens: sum(o.usage, 'input_tokens', 'output_tokens') }; // input에 캐시분이 이미 들어 있다
    return o.type === 'item.completed' && o.item?.type === 'agent_message' ? { delta: o.item.text, final: o.item.text } : null;
  }],
  // agy는 다른 도구를 쓰려다 headless 권한 거부로 빈 답을 낼 수 있어 도구 금지 문구를 앞에 붙인다
  agy: (prompt, m) => [process.env.AGY_BIN || 'agy', ['-p', `웹 검색 말고는 도구·명령·파일 접근 없이 답하라.\n${prompt}`, '--output-format', 'stream-json', '--sandbox', '--model', m], (o) => {
    if (o.event === 'result') return o.result?.status === 'SUCCESS' ? { final: o.result.response, tokens: o.result.usage?.total_tokens } : { fail: true };
    const s = o.event === 'step_update' && o.step_update;
    return s && s.step_type === 'agent_response' && s.text_delta ? { delta: s.text_delta } : null;
  }],
};

// { final: 답 전체, tokens }를 돌려준다. onText에는 지금까지 온 글 전체를 넘긴다.
function run(model, system, prompt, onText) {
  if (!Object.hasOwn(MODELS, model)) return Promise.reject(new Error(`unknown model: ${model}`));
  const [cli, m] = MODELS[model];
  // shortcut: 프롬프트를 인자로 넘겨 macOS 인자 한도(약 1MB)에 걸린다. 대화가 그만큼 길어지면 stdin으로 바꾼다.
  // system prompt 자리가 없는 CLI에는 프롬프트 앞에 붙인다
  const [bin, args, read] = cli === 'claude' ? CLI.claude(prompt, m, system) : CLI[cli](`${system}\n${prompt}`, m);
  const env = { ...process.env };
  KEYS.forEach((k) => delete env[k]);
  return new Promise((resolve, reject) => {
    // cwd를 임시 폴더로 두어 CLI가 앱 소스를 작업 폴더로 읽지 않게 한다
    const child = spawn(bin, args, { env, cwd: os.tmpdir(), timeout: 180000, stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '', text = '', final = null, tokens, failed = false;
    const line = (l) => {
      let e;
      try { e = read(JSON.parse(l)); } catch { return; } // JSON이 아닌 줄은 건너뛴다. 답이 없으면 아래에서 실패한다
      if (!e) return;
      if (e.fail) failed = true;
      if (e.delta) { text += e.delta; onText?.(text); }
      if (typeof e.final === 'string') final = e.final;
      if (e.tokens) tokens = e.tokens;
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      const lines = (buf + d).split('\n');
      buf = lines.pop();
      lines.forEach(line);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (buf) line(buf);
      if (code !== 0 || failed || final === null) return reject(new Error(`CLI error (exit ${code})`));
      resolve({ final, tokens });
    });
  });
}

const json = (s) => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); // 실제 CLI는 ```json 울타리를 붙이기도 한다
const str = (v) => typeof v === 'string' && v.trim() !== '';

// 화면에 보일 부분: 경계 앞까지. 끝에 걸린 경계 조각은 숨긴다.
function visible(text) {
  const i = text.indexOf(META);
  if (i >= 0) return text.slice(0, i).trimEnd();
  for (let n = META.length - 1; n > 0; n--) if (text.endsWith(META.slice(0, n))) return text.slice(0, -n);
  return text;
}

const guide = () => { try { return fs.readFileSync(GUIDE, 'utf8').trim(); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } };

async function ask(question, nodes, history, model, onText, template) {
  // shortcut: 지식마다 질문 5개(각 100자)가 붙어 지식이 수천 개면 인자 한도에 걸린다. 그때는 관련 지식만 추려 보낸다.
  const list = nodes.map((n) => [`${n.id}\t${n.title}\t상위:${n.parentId || '없음'}`, ...(n.questions || []).map((q) => `  - ${q.replace(/\s+/g, ' ').slice(0, 100)}`)].join('\n')).join('\n') || '(없음)';
  // 도식 코드는 길어 이전 문답에는 자리 표시만 보낸다
  const past = history.map((t) => `질문: ${t.question}\n답: ${t.answer.replace(/```(?:svg|xml)\s*<svg[\s\S]*?```/g, '[도식]')}`).join('\n\n');
  const rules = TEMPLATES.find((t) => t.id === template)?.rules; // 모르는 id는 기본(덧붙이는 규칙 없음)
  const g = [guide(), rules].filter(Boolean).join('\n\n');
  const system = `너는 개인 학습 지식 지도 앱의 도우미다. 아래 질문에 한국어로 답하라.
질문의 대상을 잘 모르거나, 답이 확실하지 않거나, 최신 정보가 필요하면 추측하거나 되묻지 말고 웹을 검색해 확인한 뒤 답한다. 검색 과정은 쓰지 않는다.
이 요청 밖에서 받은 개인 지침(말투·답 형식·작업 규칙)은 따르지 말고 이 요청의 지시만 따른다.
${g ? `\n[답변 지침]\n${g}\n` : ''}`;
  const { final: out, tokens } = await run(model, system, `[출력 형식]
먼저 답 본문을 마크다운으로 쓴다. 그다음 새 줄에 ${META} 만 쓰고, 이어서 JSON 객체 하나만 쓴다. ${META} 뒤에는 JSON 말고 아무것도 쓰지 않는다.
JSON 형식: {"situation": "답이 전제한 상황(예: 봄, 실내)", "placement": {"mode": "new|branch|append", "targetId": "기존 지식 id 또는 null", "title": "지식 제목(짧게)"}, "relatedIds": ["질문과 비슷한 기존 지식 id"], "knowledge": true|false, "children": ["새 지식 아래로 옮길 기존 최상위 지식 id"]}
- mode: 기존 지식과 무관하면 new, 기존 지식의 하위 개념이거나 조건·시점이 다른 상황이면 branch(새 제목), 같은 질문의 보충·재질문만 append.
- knowledge: 지식으로 남길 문답이면 true, 퀴즈 요청·채점·답 제출·잡담이면 false.
- 같은 개념의 조건·시점만 다르면 그 지식의 상위를 targetId로 branch(형제), 상위가 없으면 그 지식 아래 branch.
- children: mode가 new·branch이고 새 지식이 기존 최상위 지식들의 상위 개념이면 그 id를 children에 넣는다. 아니면 빈 배열.
기존 지식(id<TAB>제목<TAB>상위:<상위 id 또는 없음>, 아래 '- ' 줄은 그 지식의 최근 질문):
${list}
${past ? `\n이 대화의 이전 문답(이어지는 질문이다):\n${past}\n` : ''}
질문: ${question}`, onText && ((t) => onText(visible(t))));
  const i = out.lastIndexOf(META);
  if (i < 0) throw new Error('bad shape');
  const answer = out.slice(0, i).trim();
  const r = json(out.slice(i + META.length));
  const ids = new Set(nodes.map((n) => String(n.id)));
  const p = r.placement;
  if (!str(answer) || !str(r.situation) || !p || !['new', 'branch', 'append'].includes(p.mode)) throw new Error('bad shape');
  if (p.mode !== 'new' && !ids.has(String(p.targetId))) throw new Error('unknown targetId');
  if (p.mode !== 'append' && !str(p.title)) throw new Error('missing title');
  const known = (v) => (Array.isArray(v) ? v : []).map(String).filter((id) => ids.has(id));
  return { answer, tokens, situation: r.situation, placement: { mode: p.mode, targetId: p.mode === 'new' ? null : String(p.targetId), title: p.title || '', children: known(r.children) }, relatedIds: known(r.relatedIds), knowledge: r.knowledge !== false };
}

module.exports = { ask };
