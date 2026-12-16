const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const MODELS = {
  'Xenova/multilingual-e5-small': { query: 'query: ', passage: 'passage: ', pooling: 'mean' },
  'Xenova/multilingual-e5-base': { query: 'query: ', passage: 'passage: ', pooling: 'mean' },
  'Xenova/bge-m3': { query: '', passage: '', pooling: 'cls' },
};
const DEFAULT_MODEL = 'Xenova/multilingual-e5-small';
const CHUNK = 1200, MIN_CHUNK = 80, BUDGET = 10000, SAME = 0.93, SPREAD = 0.06;

const hash = (s) => createHash('sha1').update(s).digest('hex');
const cosine = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

function walk(dir, rel = '') {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const r = path.join(rel, e.name);
    if (e.name.startsWith('.')) return [];
    if (e.isDirectory()) return walk(dir, r);
    return e.name.endsWith('.md') ? [r.normalize('NFC')] : [];
  });
}

function sections(file, text) {
  const out = [];
  let head = '', buf = [];
  const flush = () => {
    const body = buf.join('\n').trim();
    buf = [];
    if (!body) return;
    const parts = body.split(/\n\s*\n/).flatMap((para) => (para.length <= CHUNK ? [para] : para.split('\n')))
      .flatMap((line) => (line.length <= CHUNK ? [line] : line.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g'))));
    let cur = '';
    for (const part of parts) {
      if (cur && cur.length + part.length + 2 > CHUNK) { out.push({ file, head, text: cur }); cur = ''; }
      cur = cur ? `${cur}\n\n${part}` : part;
    }
    if (cur) out.push({ file, head, text: cur });
  };
  for (const line of text.split('\n')) {
    if (/^#{1,6}\s/.test(line)) { flush(); head = line.replace(/^#+\s*/, '').trim(); continue; }
    buf.push(line);
  }
  flush();
  return out.filter((s) => norm(s.text).length >= MIN_CHUNK);
}

function open(cacheDir, baseDir, opts = {}) {
  const name = opts.model || process.env.APP_PROFILE_MODEL || DEFAULT_MODEL;
  const spec = MODELS[name] || MODELS[DEFAULT_MODEL];
  const minScore = opts.minScore ?? Number(process.env.APP_PROFILE_MIN || 0.855);
  const budget = opts.budget ?? BUDGET;
  const file = path.join(cacheDir, `profile-${hash(name).slice(0, 8)}.json`);
  let vecs = {};
  try { vecs = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}

  let model = null;
  const load = () => (model ||= (async () => {
    const t = require('@huggingface/transformers');
    t.env.cacheDir = path.join(cacheDir, 'models');
    t.env.allowRemoteModels = !process.env.FAKE_CLI_DIR;
    return t.pipeline('feature-extraction', name, { dtype: 'q8' });
  })().catch((e) => { model = null; throw e; }));
  const embed = async (text) => Array.from((await (await load())(text, { pooling: spec.pooling, normalize: true })).data);

  const chunks = () => walk(baseDir)
    .filter((f) => f !== path.join('wiki', 'index.md'))
    .flatMap((f) => sections(f, fs.readFileSync(path.join(baseDir, f), 'utf8')));

  async function refresh() {
    const list = chunks();
    const live = {};
    for (const c of list) {
      const key = hash(c.head + '\n' + c.text);
      live[key] = vecs[key] || await embed(spec.passage + [c.head, c.text].filter(Boolean).join('\n'));
      c.vec = live[key];
    }
    vecs = live;
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(vecs));
    fs.renameSync(`${file}.tmp`, file);
    return list;
  }

  async function find(question) {
    if (!baseDir || !fs.existsSync(baseDir)) return { score: 0, picks: [] };
    const list = await refresh();
    const q = await embed(spec.query + question);
    const ranked = list.map((c) => ({ ...c, score: cosine(q, c.vec) })).sort((a, b) => b.score - a.score);
    const top = ranked[0]?.score || 0;
    if (top < minScore) return { score: top, picks: [] };
    const picks = [], seen = new Set();
    let used = 0;
    for (const c of ranked) {
      if (c.score < top - SPREAD) break;
      const key = norm(c.text);
      if (seen.has(key) || picks.some((p) => cosine(p.vec, c.vec) >= SAME)) continue;
      if (used + c.text.length > budget) continue;
      seen.add(key);
      picks.push(c);
      used += c.text.length;
    }
    return { score: top, picks };
  }

  const format = (picks) => picks.map((c) => `[${c.file}${c.head ? ` · ${c.head}` : ''}]\n${c.text}`).join('\n\n');
  return { find, format, refresh };
}

module.exports = { open, MODELS };
