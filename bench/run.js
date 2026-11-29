const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { COMBOS, QUESTIONS, OUT, resultFile, withEffort, isLimit } = require('./config');

const live = {};
const realSpawn = cp.spawn;
cp.spawn = (bin, args, opts) => {
  const cli = path.basename(bin);
  const job = live[cli];
  const child = realSpawn(bin, withEffort(cli, args, job.effort), { ...opts, stdio: [opts.stdio[0], 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { job.stdout += d; });
  child.stderr.on('data', (d) => { job.stderr += d; });
  return child;
};
const MODELS = require('../src/models');
const ai = require('../src/ai');

const image = (id) => {
  const jpg = path.join(__dirname, 'images', `${id}.jpg`);
  if (!fs.existsSync(jpg)) cp.execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', jpg.replace(/jpg$/, 'svg'), '--out', jpg]);
  return { path: jpg, name: `${id}.jpg`, kind: 'image' };
};

async function checkImages(text) {
  const urls = [...text.matchAll(/!\[[^\]]*\]\((https:\/\/(?:[^()\s]|\([^()\s]*\))+)/g)].map((m) => m[1]);
  return Promise.all(urls.map(async (url) => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'model-bench/1.0' }, signal: AbortSignal.timeout(15000) });
      await r.body?.cancel();
      return { url, status: r.status, ok: r.ok && (r.headers.get('content-type') || '').startsWith('image/') };
    } catch (e) { return { url, status: e.name, ok: false }; }
  }));
}

async function measure(combo, q) {
  const job = live[combo.cli] = { effort: combo.effort, stdout: '', stderr: '' };
  MODELS[combo.key] = [combo.cli, combo.model];
  const start = Date.now();
  let first = null, text = '', answer, tokens, error;
  try {
    const r = await ai.ask(q.text, [], [], combo.key, (t) => { if (t) { first ??= Date.now() - start; text = t; } }, undefined, q.image ? [image(q.image)] : []);
    ({ answer, tokens } = r);
  } catch (e) { error = e.message; }
  const totalMs = Date.now() - start;
  fs.writeFileSync(path.join(OUT, 'raw', `${q.id}__${combo.key}.log`), `${job.stdout}\n--- stderr ---\n${job.stderr}`);
  const formatError = Boolean(error) && !error.startsWith('CLI error') && Boolean(text);
  const timeout = Boolean(error) && totalMs >= 179000;
  const limited = Boolean(error) && !formatError && isLimit(job.stdout, job.stderr);
  answer ??= text;
  return { q: q.id, combo: combo.key, ok: !error, error, formatError, timeout, limited, firstMs: first, totalMs, tokens, answer, imageChecks: await checkImages(answer) };
}

async function main() {
  const { values } = parseArgs({ options: { only: { type: 'string' }, q: { type: 'string' }, list: { type: 'boolean' } } });
  const pick = (list, key, filter) => (filter ? list.filter((x) => filter.split(',').some((f) => x[key].includes(f))) : list);
  const combos = pick(COMBOS, 'key', values.only);
  const questions = pick(QUESTIONS, 'id', values.q);
  fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true });
  const done = (c, q) => {
    try { const r = JSON.parse(fs.readFileSync(resultFile(q.id, c.key))); return r.ok || r.formatError || r.timeout; } catch { return false; }
  };
  const todo = questions.flatMap((q) => combos.map((c) => [c, q]).sort(() => Math.random() - 0.5)).filter(([c, q]) => !done(c, q));
  console.log(`조합 ${combos.length} × 문항 ${questions.length}, 남은 호출 ${todo.length}`);
  if (values.list) return combos.forEach((c) => console.log(c.key));
  const blocked = new Set();
  let n = 0;
  await Promise.all([...new Set(combos.map((c) => c.cli))].map(async (cli) => {
    for (const [combo, q] of todo.filter(([c]) => c.cli === cli)) {
      if (blocked.has(combo.model)) continue;
      const r = await measure(combo, q);
      fs.writeFileSync(resultFile(q.id, combo.key), JSON.stringify(r, null, 1));
      if (r.limited) blocked.add(combo.model);
      const sec = (ms) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)}s`);
      console.log(`[${++n}/${todo.length}] ${q.id} ${combo.key} 첫글자 ${sec(r.firstMs)} 전체 ${sec(r.totalMs)} ${r.ok ? 'OK' : r.limited ? '한도' : `실패: ${r.error}`}`);
    }
  }));
  if (blocked.size) console.log(`한도에 걸려 건너뜀: ${[...blocked].join(', ')}. 한도가 풀린 뒤 같은 명령을 다시 실행해.`);
}

main();
