// AI: 고른 모델의 구독 CLI(claude·codex·agy) 하위 프로세스. API 키는 환경에서 뺀다.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const MODELS = require('./models');
const TEMPLATES = require('./templates');
const { FOLDERS } = require('./vault');

const KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'];
const GUIDE = path.join(__dirname, '..', 'answer-rule.md');
const DEFAULT_RULE = path.join(__dirname, '..', 'default_rule.md');
const PROFILE_DIR = process.env.APP_PROFILE_DIR ?? path.join(os.homedir(), 'Documents', 'base_data');
const profile = () => (PROFILE_DIR && fs.existsSync(path.join(PROFILE_DIR, 'wiki', 'index.md')) ? PROFILE_DIR : '');
const META = '<<<META>>>'; // 답 본문과 저장 정보(JSON)의 경계

// 사용량 항목의 합. 사용량이 없으면 undefined(토큰 표시 안 함)
const sum = (u, ...keys) => u && keys.reduce((n, k) => n + (u[k] || 0), 0);

// 첨부는 {path, name, kind: image|pdf|text}. 프롬프트에서는 순서대로 [첨부 N: 이름]으로 부른다
const label = (f, i) => `[첨부 ${i + 1}: ${f.name}]`;
const inline = (f, i) => `${label(f, i)}\n${fs.readFileSync(f.path, 'utf8')}\n[첨부 ${i + 1} 끝]`;

// CLI별 [실행 파일, 인자, stdout 한 줄(JSON) → { delta: 이어지는 글 } | { final: 답 전체 } | { tokens: 소모 토큰 합 } | { fail } | 무시, stdin에 쓸 글]
const CLI = {
  // system(답변 지침 등 매번 같은 부분)은 system prompt로 보내 캐시를 다시 쓴다.
  // 첨부가 있으면 파일 도구를 주지 않고 내용 블록으로 stdin에 보낸다
  claude: (prompt, m, system, files, dir, effort) => {
    const blocks = files.flatMap((f, i) => (f.kind === 'text' ? [{ type: 'text', text: inline(f, i) }] : [{ type: 'text', text: label(f, i) }, {
      type: f.kind === 'pdf' ? 'document' : 'image',
      source: { type: 'base64', media_type: f.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', data: fs.readFileSync(f.path, 'base64') },
    }]));
    const input = files.length ? `${JSON.stringify({ type: 'user', message: { role: 'user', content: [...blocks, { type: 'text', text: prompt }] } })}\n` : undefined;
    return [process.env.CLAUDE_BIN || 'claude', ['-p', ...(input ? ['--input-format', 'stream-json'] : [prompt]), '--system-prompt', system, '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', m,
      // 사용자의 CLAUDE.md·hook·plugin이 답에 섞이지 않게 끄고, 도구는 웹 검색만 준다
      '--safe-mode', '--tools', 'WebSearch', '--allowedTools', 'WebSearch', ...(effort ? ['--effort', effort] : [])], (o) => {
      if (o.type === 'result') return o.is_error ? { fail: true } : { final: o.result, tokens: sum(o.usage, 'input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens') };
      const d = o.type === 'stream_event' && o.event.delta;
      return d && d.type === 'text_delta' ? { delta: d.text } : null;
    }, input];
  },
  // codex는 글자 단위가 아니라 완성된 답을 한 번에 보낸다. PDF 입력은 없고 이미지는 -i, 글은 프롬프트에 넣어 stdin으로 보낸다
  codex: (prompt, m, system, files) => {
    if (files.some((f) => f.kind === 'pdf')) throw new Error('pdf not supported');
    const images = files.flatMap((f, i) => (f.kind === 'image' ? [{ path: f.path, label: label(f, i) }] : []));
    const full = [system, images.length && `함께 보낸 이미지는 차례대로 ${images.map((f) => f.label).join(', ')}이다.`,
      ...files.flatMap((f, i) => (f.kind === 'text' ? [inline(f, i)] : [])), prompt].filter(Boolean).join('\n');
    return [process.env.CODEX_BIN || 'codex', ['exec', '-s', 'read-only', '--skip-git-repo-check', '--ephemeral', '--json', '--ignore-user-config', '-c', 'web_search="live"', '-m', m,
      ...images.flatMap((f) => ['-i', f.path]), files.length ? '-' : full], (o) => {
      if (o.type === 'turn.completed') return { tokens: sum(o.usage, 'input_tokens', 'output_tokens') }; // input에 캐시분이 이미 들어 있다
      return o.type === 'item.completed' && o.item?.type === 'agent_message' ? { delta: o.item.text, final: o.item.text } : null;
    }, files.length ? full : undefined];
  },
  // agy는 다른 도구를 쓰려다 headless 권한 거부로 빈 답을 낼 수 있어 도구 금지 문구를 앞에 붙인다.
  // 첨부는 dir(이번 호출의 사본만 둔 공백 없는 임시 폴더)의 파일을 @경로로 읽게 한다
  agy: (prompt, m, system, files, dir) => {
    const refs = files.map((f, i) => `${label(f, i)} @${path.join(dir, `${i + 1}${path.extname(f.path)}`)}`);
    return [process.env.AGY_BIN || 'agy', ['-p', [`${files.length ? '첨부 파일 읽기와 ' : ''}웹 검색 말고는 도구·명령·파일 접근 없이 답하라.`, system, ...refs, prompt].join('\n'),
      '--output-format', 'stream-json', '--sandbox', '--model', m, ...(dir ? ['--add-dir', dir] : [])], (o) => {
      if (o.event === 'result') return o.result?.status === 'SUCCESS' ? { final: o.result.response, tokens: o.result.usage?.total_tokens } : { fail: true };
      const s = o.event === 'step_update' && o.step_update;
      return s && s.step_type === 'agent_response' && s.text_delta ? { delta: s.text_delta } : null;
    }];
  },
};

// { final: 답 전체, tokens }를 돌려준다. onText에는 지금까지 온 글 전체를 넘긴다.
async function run(model, system, prompt, onText, files, signal, effort) {
  if (!Object.hasOwn(MODELS, model)) throw new Error(`unknown model: ${model}`);
  const [cli, m] = MODELS[model];
  const dir = cli === 'agy' && files.length ? fs.mkdtempSync(path.join(os.tmpdir(), 'att-')) : undefined;
  try {
    files.forEach((f, i) => dir && fs.copyFileSync(f.path, path.join(dir, `${i + 1}${path.extname(f.path)}`)));
    return await call(CLI[cli](prompt, m, system, files, dir, effort), onText, signal);
  } finally { if (dir) fs.rmSync(dir, { recursive: true, force: true }); }
}

// shortcut: 첨부가 없으면(agy는 항상) 프롬프트를 인자로 넘겨 macOS 인자 한도(약 1MB)에 걸린다. 대화가 그만큼 길어지면 stdin으로 바꾼다.
function call([bin, args, read, input], onText, signal) {
  const env = { ...process.env };
  KEYS.forEach((k) => delete env[k]);
  return new Promise((resolve, reject) => {
    // cwd를 임시 폴더로 두어 CLI가 앱 소스를 작업 폴더로 읽지 않게 한다
    const child = spawn(bin, args, { env, cwd: os.tmpdir(), timeout: 180000, signal, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'ignore'] });
    child.stdin?.on('error', () => {}); // CLI가 먼저 끝나면 아래 종료코드로 실패한다
    child.stdin?.end(input);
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

const guide = (file = GUIDE) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } };

async function ask(question, nodes, history, model, onText, template, files = [], context = '') {
  // shortcut: 지식마다 질문 5개(각 100자)가 붙어 지식이 수천 개면 인자 한도에 걸린다. 그때는 관련 지식만 추려 보낸다.
  const list = nodes.map((n) => [`${n.id}\t${n.title}`, ...(n.questions || []).map((q) => `  - ${q.replace(/\s+/g, ' ').slice(0, 100)}`)].join('\n')).join('\n') || '(없음)';
  // 도식 코드는 길어 이전 문답에는 자리 표시만 보낸다
  // shortcut: 이어 묻기마다 이전 첨부를 모두 다시 보낸다. 합이 모델 한도를 넘는 대화는 답을 못 받는다(새 채팅으로).
  const sent = [...history.flatMap((t) => t.files || []), ...files];
  const tags = (list = []) => (list.length ? ` ${list.map((f) => label(f, sent.indexOf(f))).join(' ')}` : '');
  const past = history.map((t) => `질문: ${t.question}${tags(t.files)}\n답: ${t.answer.replace(/```(?:svg|xml)\s*<svg[\s\S]*?```/g, '[도식]')}`).join('\n\n');
  const rules = TEMPLATES.find((t) => t.id === template)?.rules; // 기본과 모르는 id는 answer-rule.md 대신 default_rule.md만 보낸다
  const g = rules ? [guide(), rules].filter(Boolean).join('\n\n') : guide(DEFAULT_RULE);
  const system = `너는 개인 학습 지식 지도 앱의 도우미다. 아래 질문에 한국어로 답하라.
질문의 대상을 잘 모르거나, 답이 확실하지 않거나, 최신 정보가 필요하면 추측하거나 되묻지 말고 웹을 검색해 확인한 뒤 답한다. 검색 과정은 쓰지 않는다.
이 요청 밖에서 받은 개인 지침(말투·답 형식·작업 규칙)은 따르지 말고 이 요청의 지시만 따른다.
${profile() ? `질문이 사용자 본인(성향·경력·업무·학습·생각)에 관한 것이고 프롬프트에 [사용자 자료 발췌]가 있으면 그 내용을 근거로 답한다. 근거로 쓴 파일 이름을 답 끝에 적는다. 발췌에 없는 내용은 추측하지 말고 자료에 없다고 말한다. 본인 질문이 아니면 발췌를 쓰지 않는다.\n\n[사용자 자료 목록]\n${fs.readFileSync(path.join(profile(), 'wiki', 'index.md'), 'utf8').trim()}\n` : ''}${g ? `\n[답변 지침]\n${g}\n` : ''}`;
  const { final: out, tokens } = await run(model, system, `[출력 형식]
먼저 답 본문을 마크다운으로 쓴다. 그다음 새 줄에 ${META} 만 쓰고, 이어서 JSON 객체 하나만 쓴다. ${META} 뒤에는 JSON 말고 아무것도 쓰지 않는다.
JSON 형식: {"title": "질문과 답의 핵심 키워드·문맥으로 지은 지식 제목(20자 이하)", "situation": "답이 전제한 상황(예: 봄, 실내)", "relatedIds": ["질문과 비슷한 기존 지식 id"], "folder": "${FOLDERS.join('|')} 중 이 지식을 두기에 가장 알맞은 주제 폴더 하나"}
기존 지식(id<TAB>제목, 아래 '- ' 줄은 그 지식의 최근 질문):
${list}
${context ? `\n[사용자 자료 발췌]\n${context}\n` : ''}${past ? `\n이 대화의 이전 문답(이어지는 질문이다):\n${past}\n` : ''}
질문: ${question}${tags(files)}`, onText && ((t) => onText(visible(t))), sent);
  const i = out.lastIndexOf(META);
  if (i < 0) throw new Error('bad shape');
  const answer = out.slice(0, i).trim();
  const r = json(out.slice(i + META.length));
  const ids = new Set(nodes.map((n) => String(n.id)));
  if (!str(answer) || !str(r.situation)) throw new Error('bad shape');
  const known = (v) => (Array.isArray(v) ? v : []).map(String).filter((id) => ids.has(id));
  return { answer, tokens, title: str(r.title) ? r.title.replace(/\s+/g, ' ').trim().slice(0, 20) : '', situation: r.situation, relatedIds: known(r.relatedIds), folder: FOLDERS.includes(r.folder) ? r.folder : '자료' };
}

const KINDS = ['rel', 'tier', 'flow', 'solve', 'vs'];
const brief = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

async function relate(node, cands, signal) {
  const list = cands.map((c) => `${c.id}\t${brief(c.title, 80)}\t${brief(c.body, 300)}`).join('\n');
  const { final } = await run('Haiku', '너는 개인 학습 지식 지도 앱에서 두 지식의 관계를 판단하는 도우미다. 이 요청 밖에서 받은 개인 지침은 따르지 않고, 도구 없이 JSON만 답한다.', `기준 지식: ${brief(node.title, 80)}
${brief(node.body, 800)}

후보(id<TAB>제목<TAB>내용 앞부분, 비슷한 순):
${list}

[출력 형식] JSON 객체 하나만 쓴다: {"picks": [{"id": "후보 id", "kind": "rel|tier|flow|solve|vs", "name": "관계 이름(10자 안팎)", "why": "근거 한 문장(40자 안쪽)"}]}
- 기준 지식과 관련 없는 후보는 뺀다. 관련이 큰 순서로 최대 3개.
- kind: rel 연관, tier 상하위(기준이 상위), flow 흐름(기준 다음 단계가 후보), solve 해결(기준이 후보의 문제를 해결), vs 대립. 맞는 것이 없으면 rel.`, null, [], signal, 'low');
  const r = json(final);
  const ids = new Set(cands.map((c) => String(c.id))), seen = new Set();
  return (Array.isArray(r.picks) ? r.picks : [])
    .filter((p) => p && ids.has(String(p.id)) && !seen.has(String(p.id)) && seen.add(String(p.id)) && str(p.why))
    .slice(0, 3)
    .map((p) => ({ id: String(p.id), kind: KINDS.includes(p.kind) ? p.kind : 'rel', name: str(p.name) ? brief(p.name, 30) : null, why: brief(p.why, 300) }));
}

async function classify(paths) {
  const { final } = await run('Haiku', '너는 개인 지식 폴더를 정리하는 도우미다. 이 요청 밖에서 받은 개인 지침은 따르지 않고, 도구 없이 JSON만 답한다.', `[주제 폴더 분류]
아래 각 글(wiki 기준 상대 경로)을 ${FOLDERS.join('·')} 중 알맞은 폴더 하나에 넣는다.
[출력 형식] JSON 객체 하나만 쓴다: {"items": [{"path": "아래 상대 경로 그대로", "folder": "${FOLDERS.join('|')}"}]}
${paths.map((p) => `- ${p}`).join('\n')}`, null, [], undefined, 'low');
  const items = json(final).items;
  if (!Array.isArray(items)) throw new Error('bad shape');
  const by = new Map(items.map((i) => [i?.path, i?.folder]));
  return paths.map((path) => ({ path, folder: FOLDERS.includes(by.get(path)) ? by.get(path) : '자료' }));
}

module.exports = { ask, relate, classify, profile };
