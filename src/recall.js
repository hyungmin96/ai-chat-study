const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const ai = require('./ai');

const MODEL = 'Xenova/multilingual-e5-small';
const PICK = 5, FOUND = 20, SNIP = 30, MIN_SCORE = 0.9;
const MODES = ['title', 'body', 'both', 'vec'];

const hash = (s) => createHash('sha1').update(s).digest('hex');
const pairOf = (a, b) => [a, b].sort().join('|');
const cosine = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const words = (s) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => [...w].length >= 2));
const jaccard = (a, b) => { const all = new Set([...a, ...b]); return all.size ? [...a].filter((w) => b.has(w)).length / all.size : 0; };
const count = (text, q) => { let n = 0; for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) n++; return n; };

function open(dir, db) {
  const file = path.join(dir, 'recall.json');
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const vecs = saved.vecs || {}, recs = saved.recs || {}, ignored = new Set(saved.ignored || []);
  const keep = () => {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ vecs, recs, ignored: [...ignored] }));
    fs.renameSync(tmp, file);
  };

  let model = null;
  const load = () => (model ||= (async () => {
    const t = require('@huggingface/transformers');
    t.env.cacheDir = path.join(dir, 'models');
    t.env.allowRemoteModels = !process.env.FAKE_CLI_DIR;
    return t.pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  })().catch((e) => { model = null; throw e; }));
  const embed = async (text) => {
    const out = await (await load())(text.slice(0, 2000), { pooling: 'mean', normalize: true });
    return Array.from(out.data);
  };

  const notes = () => db.listMap().nodes.map((n) => ({
    id: n.id, title: n.title, parentId: n.parentId,
    body: db.getTimeline(n.id).map((e) => [e.question, e.answer].filter(Boolean).join('\n')).join('\n\n'),
  }));

  let queue = Promise.resolve();
  const refresh = () => (queue = queue.catch(() => {}).then(async () => {
    const all = notes();
    let changed = false;
    for (const n of all) {
      const h = hash(`${n.title}\n${n.body}`);
      if (vecs[n.id]?.h === h) continue;
      vecs[n.id] = { h, v: await embed(`passage: ${n.title}\n${n.body}`) };
      delete recs[n.id];
      changed = true;
    }
    const ids = new Set(all.map((n) => n.id));
    for (const id of Object.keys(vecs)) if (!ids.has(id)) { delete vecs[id]; delete recs[id]; changed = true; }
    if (changed) keep();
    return all;
  }));

  const recommend = async (id, signal) => {
    const all = await refresh();
    const me = all.find((n) => n.id === id);
    if (!me || !vecs[id]) throw new Error('unknown node');
    const { links } = db.listMap();
    const byId = new Map(all.map((n) => [n.id, n]));
    const joined = (b) => b === me.parentId || byId.get(b)?.parentId === id
      || links.some((l) => (l.source === id && l.target === b) || (l.source === b && l.target === id));
    const open = (b) => b !== id && byId.has(b) && !joined(b) && !ignored.has(pairOf(id, b));
    if (!recs[id]) {
      const mine = words(`${me.title}\n${me.body}`);
      const cands = all.filter((n) => open(n.id) && vecs[n.id]).map((n) => {
        const cos = cosine(vecs[id].v, vecs[n.id].v), jac = jaccard(mine, words(`${n.title}\n${n.body}`));
        return { ...n, cos, jac, score: 0.8 * cos + 0.2 * jac };
      }).filter((c) => c.score >= MIN_SCORE).sort((a, b) => b.score - a.score).slice(0, PICK);
      signal?.throwIfAborted();
      const picks = cands.length ? await ai.relate(me, cands, signal) : [];
      recs[id] = picks.map((p) => { const { score, cos, jac } = cands.find((c) => c.id === p.id); return { ...p, score, cos, jac }; });
      keep();
    }
    return recs[id].filter((r) => open(r.id) && r.score >= MIN_SCORE).map((r) => ({ ...r, title: byId.get(r.id).title }));
  };

  const ignore = (a, b) => { ignored.add(pairOf(a, b)); keep(); };

  const find = async (text, mode) => {
    const q = typeof text === 'string' ? text.trim().toLowerCase() : '';
    if (!q || !MODES.includes(mode)) return [];
    if (mode === 'vec') {
      const all = await refresh();
      const v = await embed(`query: ${q}`);
      return all.filter((n) => vecs[n.id]).map((n) => ({ ...hits(n, q), score: cosine(v, vecs[n.id].v) }))
        .sort((a, b) => b.score - a.score).slice(0, FOUND);
    }
    return notes().map((n) => hits(n, q)).filter((h) => (mode !== 'body' && h.inTitle) || (mode !== 'title' && h.inBody)).slice(0, FOUND);
  };
  const hits = (n, q) => {
    const body = n.body.replace(/\s+/g, ' '), at = body.toLowerCase().indexOf(q);
    const snip = at < 0 ? '' : `${at > SNIP ? '…' : ''}${body.slice(Math.max(0, at - SNIP), at + q.length + SNIP)}${at + q.length + SNIP < body.length ? '…' : ''}`;
    return { id: n.id, title: n.title, inTitle: count(n.title.toLowerCase(), q), inBody: count(body.toLowerCase(), q), snip };
  };

  return { refresh, recommend, ignore, find, warm: load };
}

module.exports = { open };
