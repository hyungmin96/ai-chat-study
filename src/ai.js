// AI: `claude -p --output-format json` 하위 프로세스(구독 사용량). ANTHROPIC_API_KEY는 환경에서 뺀다.
const { execFile } = require('node:child_process');

function run(prompt) {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  const bin = process.env.CLAUDE_BIN || 'claude';
  return new Promise((resolve, reject) => {
    const child = execFile(bin, ['-p', prompt, '--output-format', 'json'], { env, timeout: 120000, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout) => {
        if (err) return reject(err);
        try {
          const out = JSON.parse(stdout);
          if (out.is_error || typeof out.result !== 'string') throw new Error('CLI error result');
          const s = out.result;
          resolve(JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))); // 실제 CLI는 ```json 울타리를 붙이기도 한다
        } catch (e) { reject(e); }
      });
    child.stdin?.end();
  });
}

const str = (v) => typeof v === 'string' && v.trim() !== '';

async function ask(question, nodes) {
  const list = nodes.map((n) => `${n.id}\t${n.title}`).join('\n') || '(없음)';
  const r = await run(`너는 개인 학습 지식 지도 앱의 도우미다. 아래 질문에 한국어로 답하고, JSON 객체 하나만 출력하라.
형식: {"answer": "답", "situation": "답이 전제한 상황(예: 봄, 실내)", "placement": {"mode": "new|branch|append", "targetId": "기존 지식 id 또는 null", "title": "지식 제목(짧게)"}, "relatedIds": ["질문과 비슷한 기존 지식 id"]}
- mode: 기존 지식과 무관하면 new, 기존 지식의 하위 주제면 branch, 같은 주제의 추가 문답이면 append.
기존 지식(id<TAB>제목):
${list}

질문: ${question}`);
  const ids = new Set(nodes.map((n) => String(n.id)));
  const p = r.placement;
  if (!str(r.answer) || !str(r.situation) || !p || !['new', 'branch', 'append'].includes(p.mode)) throw new Error('bad shape');
  if (p.mode !== 'new' && !ids.has(String(p.targetId))) throw new Error('unknown targetId');
  if (p.mode !== 'append' && !str(p.title)) throw new Error('missing title');
  const relatedIds = (Array.isArray(r.relatedIds) ? r.relatedIds : []).map(String).filter((id) => ids.has(id));
  return { answer: r.answer, situation: r.situation, placement: { mode: p.mode, targetId: p.mode === 'new' ? null : String(p.targetId), title: p.title || '' }, relatedIds };
}

async function compare(a, b) {
  const fmt = (n) => `제목: ${n.title}\n` + n.entries.map((e) => `- 상황: ${e.situation}\n  질문: ${e.question}\n  답: ${e.answer}`).join('\n');
  const r = await run(`두 지식을 비교해 무엇이 다르고 왜 다른지(특히 상황 차이) 한국어 3~5문장으로 설명하라. JSON 객체 하나만 출력하라: {"explanation": "설명"}

[지식 A]
${fmt(a)}

[지식 B]
${fmt(b)}`);
  if (!str(r.explanation)) throw new Error('bad shape');
  return { explanation: r.explanation };
}

module.exports = { ask, compare };
