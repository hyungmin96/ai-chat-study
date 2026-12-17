const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const NONE = '그룹 없음';
const IMAGES = '_images';
const FOLDERS = ['업무', '기술', '자료', '성향'];
const INSIDE = new RegExp(`^(${FOLDERS.join('|')})/[^/]+\\.md$`, 'i');
const MAX = 2 * 1024 * 1024;
const MAX_IMAGE = 20 * 1024 * 1024;
const IMAGE_EXT = /^(png|jpe?g|gif|webp|svg|heic|heif)$/;
const MARK = /^<!-- ([qa]):(\d+) -->\s*$/;
const ANY_MARK = /^<!-- [qa]:\d+ -->\s*$/m;
const LINK = /^\s*-\s+"?(?:(.*?)\s+)?\[\[(.+)\]\]"?\s*$/;
const BAD_MARKS = '문답 구분 표시가 맞지 않아';
const NO_TARGET = '상위·연관에 적은 지식을 찾을 수 없어';

const wikiDir = () => path.join(os.homedir(), 'Documents', 'base_data', 'wiki');
const originDir = () => path.join(os.homedir(), 'Documents', 'base_data', 'origin');
const sysDir = () => path.join(os.homedir(), 'Documents', 'base_data_sys', 'ai-chat-study');
const rootFor = (env, dbFile, home) => env.APP_VAULT || (env.APP_DB ? path.join(path.dirname(dbFile), 'vault') : home);
const fold = (p) => p.normalize('NFC').toLowerCase();
const clean = (s) => String(s ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
const trim = (s) => clean(s).replace(/^\n+/, '').trimEnd();
const oneLine = (s) => String(s ?? '').replace(/\s*[\r\n]\s*/g, ' ').trim();
const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1);

function safe(name) {
  let s = String(name).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').replace(/\.\./g, '_').trim().replace(/^\./, '_');
  while (Buffer.byteLength(s) > 200) s = [...s].slice(0, -1).join('');
  return s.replace(/[.\s]+$/, '') || '제목 없음';
}

function render({ id, title, parent, links, entries }) {
  const front = [`id: ${id}`, ...(parent ? [`상위: [[${parent}]]`] : []),
    ...(links.length ? ['연관:', ...links.map((l) => `  - ${l.name ? `${l.name} ` : ''}[[${l.to}]]`)] : [])];
  const body = entries.map((e) => `<!-- q:${e.id} -->\n${e.q ? `${e.q}\n` : ''}<!-- a:${e.id} -->\n${e.a}\n`);
  return `---\n${front.join('\n')}\n---\n# ${title}\n\n${body.join('\n')}`;
}

const frontId = (text) => clean(text).match(/^---\n((?:(?!---\n)[^\n]*\n)*?)---(?:\n|$)/)?.[1].match(/^id:\s*(\S+)/m)?.[1];

function parse(text) {
  const lines = clean(text).split('\n');
  const end = lines.indexOf('---', 1);
  if (lines[0] !== '---' || end < 0) return null;
  const doc = { id: null, title: '', parent: null, links: [], entries: [] };
  let inLinks = false;
  for (const line of lines.slice(1, end)) {
    if (!line.trim()) continue;
    let m;
    if (inLinks && (m = line.match(LINK))) { doc.links.push({ name: m[1] || null, to: m[2] }); continue; }
    inLinks = false;
    if ((m = line.match(/^id:\s*(\S+)\s*$/))) doc.id = m[1];
    else if ((m = line.match(/^상위:\s*(?:"?\[\[(.+)\]\]"?)?\s*$/))) doc.parent = m[1] || null;
    else if (/^연관:\s*(\[\])?\s*$/.test(line)) inLinks = true;
    else return null;
  }
  const rest = lines.slice(end + 1);
  let i = 0;
  const blank = () => { while (i < rest.length && !rest[i].trim()) i++; };
  blank();
  const head = rest[i]?.match(/^# (.+)$/);
  if (!head) return null;
  doc.title = head[1].trim();
  i++;
  blank();
  const next = (from) => { let j = from; while (j < rest.length && !MARK.test(rest[j])) j++; return j; };
  while (i < rest.length) {
    const q = rest[i].match(MARK);
    const j = next(i + 1);
    const a = rest[j]?.match(MARK);
    if (q?.[1] !== 'q' || a?.[1] !== 'a' || a[2] !== q[2] || doc.entries.some((e) => e.id === Number(q[2]))) return null;
    const k = next(j + 1);
    doc.entries.push({ id: Number(q[2]), q: trim(rest.slice(i + 1, j).join('\n')), a: trim(rest.slice(j + 1, k).join('\n')) });
    i = k;
  }
  return doc;
}

const fail = (why) => { throw Object.assign(new Error(why), { why }); };

const noteOf = (file, text) => {
  const doc = parse(text);
  if (doc) return { title: doc.title, answer: trim(doc.entries.map((e) => [e.q, e.a].filter(Boolean).join('\n\n')).join('\n\n')) };
  return { title: path.basename(file).replace(/\.md$/i, ''), answer: trim(clean(text).replace(/^<!-- [qa]:\d+ -->[^\S\n]*(\n|$)/gm, '')) };
};

function open(root, db) {
  const topic = root === wikiDir();
  const flat = root === originDir();
  const none = topic ? '자료' : flat ? '' : NONE;
  const sys = topic || flat ? sysDir() : root;
  const told = new Set();
  let groupDirs = new Set();
  let emptied = new Set();
  const full = (rel) => path.join(root, rel);
  const stat = (rel) => fs.lstatSync(full(rel), { throwIfNoEntry: false });
  const ensureDir = (rel) => {
    let at = '';
    for (const part of rel.split('/').filter(Boolean)) {
      at = at ? `${at}/${part}` : part;
      const s = stat(at);
      if (!s) fs.mkdirSync(full(at));
      else if (!s.isDirectory()) throw new Error(`not a folder: ${at}`);
    }
  };
  const write = (rel, data) => {
    ensureDir(dirOf(rel));
    const tmp = full(`${dirOf(rel) ? `${dirOf(rel)}/` : ''}.tmp-${randomUUID()}`);
    try {
      fs.writeFileSync(tmp, data, { flag: 'wx' });
      fs.renameSync(tmp, full(rel));
    } finally { fs.rmSync(tmp, { force: true }); }
  };
  const move = (from, to) => { ensureDir(dirOf(to)); fs.renameSync(full(from), full(to)); };
  const trash = (rel) => {
    const to = path.join(sys, '.trash', `${Date.now()}-${randomUUID().slice(0, 8)}-${nameOf(rel)}`);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(full(rel), to);
  };
  const absorb = (name) => {
    const from = full(name);
    if (!fs.lstatSync(from, { throwIfNoEntry: false })?.isDirectory()) return;
    const to = path.join(sys, name);
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from)) {
      const dest = path.join(to, f);
      fs.renameSync(path.join(from, f), fs.existsSync(dest) ? `${dest}.${randomUUID().slice(0, 8)}` : dest);
    }
    fs.rmdirSync(from);
  };

  const read = (rel) => {
    let fd;
    try {
      fd = fs.openSync(full(rel), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      if (fs.fstatSync(fd).size > MAX) return { path: rel, why: '2MB를 넘어' };
      return { path: rel, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(fd)) };
    } catch { return { path: rel, why: '읽을 수 없어' }; } finally { if (fd !== undefined) fs.closeSync(fd); }
  };
  const scan = (rel = '', out = []) => {
    for (const d of fs.readdirSync(full(rel), { withFileTypes: true })) {
      if (d.name.startsWith('.') || (!rel && (d.name === IMAGES || d.name === 'index.md' || (topic && d.name === 'daily')))) continue;
      const p = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) scan(p, out);
      else if (d.isFile() && /\.md$/i.test(d.name) && (!topic || INSIDE.test(p))) out.push(read(p));
    }
    return out;
  };
  const outside = () => {
    if (!topic || !fs.existsSync(root)) return [];
    const out = [];
    const walkDir = (rel) => {
      for (const d of fs.readdirSync(full(rel), { withFileTypes: true })) {
        if (d.name.startsWith('.') || (!rel && (d.name === IMAGES || d.name === 'index.md' || d.name === 'daily'))) continue;
        const p = rel ? `${rel}/${d.name}` : d.name;
        if (d.isDirectory()) walkDir(p);
        else if (d.isFile() && /\.md$/i.test(d.name) && !INSIDE.test(p)) out.push(p);
      }
    };
    walkDir('');
    return out;
  };
  const place = (items) => {
    const known = new Set(outside());
    for (const { path: from, folder } of items) {
      if (!known.has(from)) continue;
      const dir = FOLDERS.includes(folder) ? folder : '자료';
      const base = nameOf(from).replace(/\.md$/i, '');
      let to = `${dir}/${base}.md`;
      for (let i = 2; stat(to); i++) to = `${dir}/${base} (${i}).md`;
      move(from, to);
      for (let d = dirOf(from); d; d = dirOf(d)) { try { fs.rmdirSync(full(d)); } catch { break; } }
    }
  };

  const snapshot = () => {
    const map = db.listMap();
    const byId = new Map(map.nodes.map((n) => [n.id, n]));
    const up = new Map(map.groups.map((g) => [g.name, g.parent]));
    const used = new Set([fold(NONE), fold(IMAGES), 'index.md']);
    const seg = new Map([...up.keys()].map((g) => {
      const base = safe(g);
      let s = base;
      for (let i = 2; used.has(fold(s)); i++) s = `${base} (${i})`;
      used.add(fold(s));
      return [g, s];
    }));
    const folder = (g) => { if (flat) return ''; const out = []; for (let p = g; up.has(p); p = up.get(p)) out.unshift(seg.get(p)); return out.join('/'); };
    const doc = (n) => ({
      id: n.id,
      title: oneLine(n.title),
      parent: byId.has(n.parentId) ? oneLine(byId.get(n.parentId).title) : null,
      links: map.links.filter((l) => l.source === n.id).map((l) => ({ name: l.name ? oneLine(l.name) : null, to: oneLine(byId.get(l.target).title) })),
      entries: db.getTimeline(n.id).map((e) => ({ id: e.id, q: trim(e.question), a: trim(e.answer) })),
    });
    return { map, byId, up, seg, folder, doc };
  };

  const groupAt = (dir) => {
    const parts = dir.split('/').filter(Boolean);
    if (parts.length && fold(parts[0]) === fold(NONE)) parts.shift();
    let above = '';
    for (const part of parts) {
      const now = snapshot();
      const known = [...now.seg].find(([, s]) => fold(s) === fold(part))?.[0];
      const name = known ?? part.trim().slice(0, 30).trim();
      if (!now.up.has(name)) db.vault.ops.addGroup(name, above);
      else if (now.up.get(name) !== above) {
        if (stat(now.folder(name))) fail('같은 이름의 그룹 폴더가 다른 곳에 있어');
        if (now.up.get(name)) emptied.add(now.up.get(name));
        db.vault.ops.nest([name], above);
      }
      above = name;
    }
    return above;
  };

  const apply = (file, was) => {
    const ops = db.vault.ops;
    const now = snapshot();
    const node = now.byId.get(file.id);
    const cur = now.doc(node);
    const before = render(cur);
    const base = (was && parse(was.body)) || cur;
    const doc = parse(file.text);
    if (!doc || doc.id !== node.id || doc.entries.map((e) => e.id).join() !== base.entries.map((e) => e.id).join()) fail(BAD_MARKS);
    if (doc.title !== base.title && doc.title !== cur.title) ops.rename(node.id, doc.title);
    doc.entries.forEach((e, i) => {
      const old = base.entries[i];
      if (e.q === old.q && e.a === old.a) return;
      const mine = cur.entries.find((x) => x.id === e.id);
      if (!mine) fail(BAD_MARKS);
      const q = e.q === old.q ? mine.q : e.q, a = e.a === old.a ? mine.a : e.a;
      if (!mine.q && q) fail('메모에는 질문을 넣을 수 없어');
      if (!a || (mine.q && !q)) fail('빈 칸이 있어');
      if (q !== mine.q || a !== mine.a) ops.editEntry(e.id, { question: q, answer: a });
    });
    const find = (title, preferred, skip) => {
      const same = now.map.nodes.filter((n) => oneLine(n.title) === title && !skip.has(n.id));
      return (same.find((n) => preferred.includes(n.id)) || same.find((n) => n.id !== node.id) || same[0])?.id || fail(NO_TARGET);
    };
    if (doc.parent !== base.parent) {
      const to = doc.parent === null ? null : find(doc.parent, [node.parentId], new Set());
      if (to !== node.parentId) {
        try { ops.setParent(node.id, to); } catch { fail('상위가 서로 이어져 돌아서'); }
      }
    }
    if (JSON.stringify(doc.links) !== JSON.stringify(base.links)) {
      const mine = now.map.links.filter((l) => l.source === node.id);
      const want = new Map();
      doc.links.forEach((l) => {
        const to = find(l.to, mine.map((m) => m.target), new Set(want.keys()));
        if (to === node.id) fail('자기 자신은 연관으로 적을 수 없어');
        want.set(to, l.name);
      });
      mine.filter((l) => !want.has(l.target)).forEach((l) => ops.unlink(node.id, l.target));
      want.forEach((name, to) => {
        const old = mine.find((l) => l.target === to);
        if (!old) {
          if (now.map.links.some((l) => l.source === to && l.target === node.id)) fail('이미 이어진 지식을 또 적어');
          try { ops.link({ source: node.id, target: to, sourceHandle: 'r', targetHandle: 'l', kind: name ? 'flow' : 'tier' }); } catch (e) { fail(e.message); }
        }
        if ((old?.name || null) !== name) ops.nameLink(node.id, to, name || '');
      });
    }
    const from = was ? dirOf(was.path) : now.folder(node.label) || none;
    if (!flat && fold(dirOf(file.path)) !== fold(from)) {
      const group = groupAt(dirOf(file.path));
      if (group !== (node.label || '')) {
        ops.arrange([{ id: node.id, x: null, y: null, label: group }]);
        if (node.label) emptied.add(node.label);
      }
    }
    const after = snapshot();
    return render(after.doc(after.byId.get(node.id))) !== before;
  };

  const create = (file) => {
    const lines = clean(file.text).split('\n');
    const first = lines.findIndex((l) => l.trim());
    const head = lines[first]?.match(/^#\s+(.+)$/);
    const body = trim((head ? lines.slice(first + 1) : lines).join('\n'));
    if (!body) return;
    const title = head ? head[1].trim() : nameOf(file.path).replace(/\.md$/i, '');
    db.vault.apply(() => {
      db.vault.ops.importNotes([{ title, answer: body }], groupAt(dirOf(file.path)));
      trash(file.path);
    });
    file.gone = true;
  };

  function run(startup, result) {
    fs.mkdirSync(root, { recursive: true });
    if (!fs.lstatSync(root).isDirectory()) throw new Error('vault root is not a folder');
    emptied = new Set();
    const state = new Map(db.vault.rows().map((r) => [r.id, r]));
    const files = scan();
    const stored = new Map([...state.values()].map((r) => [fold(r.path), r.id]));
    if (startup && sys !== root) { absorb('.trash'); absorb(IMAGES); }
    if (topic) {
      const s = snapshot();
      const odd = s.map.nodes.filter((n) => !FOLDERS.includes(n.label));
      if (odd.length) db.vault.apply(() => db.vault.ops.arrange(odd.map((n) => ({ id: n.id, x: n.x, y: n.y, label: '자료' }))));
      [...s.up.keys()].filter((g) => !FOLDERS.includes(g)).forEach((g) => db.vault.ops.ungroup(g));
    }
    const started = snapshot();
    const reject = (file, why) => {
      file.bad = true;
      const key = `${file.path}\0${file.text}\0${why}`;
      if (!told.has(key)) result.rejected.push({ file: nameOf(file.path), why });
      told.add(key);
    };
    const owner = new Map();
    const fresh = [];
    for (const file of files) {
      file.id = (file.text !== undefined && frontId(file.text)) || stored.get(fold(file.path));
      if (!file.id) {
        if (file.why) reject(file, file.why);
        else if (ANY_MARK.test(clean(file.text))) reject(file, BAD_MARKS);
        else fresh.push(file);
      } else if (!started.byId.has(file.id)) {
        if (!state.has(file.id)) reject(file, '아는 지식의 id가 아니라');
      } else {
        const other = owner.get(file.id);
        const home = fold(file.path) === fold(state.get(file.id)?.path || '');
        if (!other) owner.set(file.id, file);
        else if (home) { owner.set(file.id, file); reject(other, '같은 id의 파일이 또 있어'); }
        else reject(file, '같은 id의 파일이 또 있어');
      }
    }
    for (const file of fresh) {
      try {
        create(file);
        if (file.gone) result.applied.push(nameOf(file.path));
      } catch (e) { reject(file, e.why || '노드로 만들 수 없어'); }
    }
    let pending = [...owner.values()].filter((file) => {
      const was = state.get(file.id);
      if (file.why) { reject(file, file.why); return false; }
      if (was) return file.text !== was.body || fold(file.path) !== fold(was.path);
      const now = snapshot();
      return file.text !== render(now.doc(now.byId.get(file.id))) || fold(dirOf(file.path)) !== fold(now.folder(now.byId.get(file.id).label) || none);
    });
    const dirty = fresh.length + pending.length;
    for (let moved = true; moved && pending.length;) {
      moved = false;
      pending = pending.filter((file) => {
        try {
          if (db.vault.apply(() => apply(file, state.get(file.id)))) result.applied.push(nameOf(file.path));
          moved = true;
          return false;
        } catch (e) { file.error = e.why || '반영할 수 없는 내용이 있어'; return true; }
      });
    }
    pending.forEach((file) => reject(file, file.error));
    for (const name of emptied) {
      const now = snapshot();
      if (!now.up.has(name) || stat(now.folder(name)) || now.map.nodes.some((n) => n.label === name) || [...now.up.values()].includes(name)) continue;
      if (now.up.get(name)) emptied.add(now.up.get(name));
      db.vault.ops.ungroup(name);
    }

    const now = dirty ? snapshot() : started;
    const at = new Map(files.filter((f) => !f.gone).map((f) => [fold(f.path), f]));
    for (const row of state.values()) {
      if (now.byId.has(row.id)) continue;
      const file = at.get(fold(row.path));
      if (file && file.id === row.id) { trash(file.path); at.delete(fold(file.path)); }
      db.vault.drop(row.id);
    }
    const taken = new Set();
    for (const node of now.map.nodes) {
      try {
        const was = state.get(node.id);
        const file = owner.get(node.id);
        const dir = now.folder(node.label) || none;
        const base = safe(node.title);
        const free = (p) => !taken.has(fold(p)) && (at.has(fold(p)) ? at.get(fold(p)) === file : !stat(p));
        const fits = (p) => {
          const name = nameOf(p).normalize('NFC');
          return dirOf(p).normalize('NFC') === dir && name.startsWith(base) && /^( \(\d+\))?\.md$/.test(name.slice(base.length));
        };
        let target = [was?.path, file?.path].find((p) => p && fits(p) && free(p));
        for (let i = 1; !target; i++) {
          const p = `${dir ? `${dir}/` : ''}${base}${i > 1 ? ` (${i})` : ''}.md`;
          if (free(p)) target = p;
        }
        const text = render(now.doc(node));
        const changed = !!was && was.body !== text;
        if (file?.bad) {
          taken.add(fold(file.path));
          if (!changed) continue;
          trash(file.path);
          write(target, text);
        } else if (file) {
          if (file.path !== target) move(file.path, target);
          if (file.text !== text) write(target, text);
        } else if (!was || startup || changed || was.path !== target) write(target, text);
        else { taken.add(fold(target)); continue; }
        taken.add(fold(target));
        if (was?.path !== target || was.body !== text) db.vault.put(node.id, target, text);
      } catch (e) {
        result.rejected.push({ file: `${safe(node.title)}.md`, why: '파일을 쓸 수 없어' });
        console.error('vault', e.message);
      }
    }

    const dirs = new Set([...now.up.keys()].map(now.folder));
    dirs.forEach((d) => { try { ensureDir(d); } catch (e) { console.error('vault', e.message); } });
    const stale = new Set();
    [...groupDirs, ...[...state.values()].map((r) => dirOf(r.path))].forEach((d) => { for (let p = d; p; p = dirOf(p)) stale.add(p); });
    [...stale].filter((d) => !dirs.has(d)).sort((a, b) => b.length - a.length).forEach((d) => {
      try { if (stat(d)?.isDirectory()) fs.rmdirSync(full(d)); } catch {}
    });
    groupDirs = dirs;

    const index = [...now.up.keys(), ''].map((g) => {
      const rows = now.map.nodes.filter((n) => (n.label || '') === g).map((n) => {
        const line = n.summary.split('\n')[0];
        return `- [[${oneLine(n.title)}]]${line ? ` — ${line}` : ''}`;
      });
      return rows.length ? `## ${g || NONE}\n${rows.join('\n')}\n` : '';
    }).filter(Boolean).join('\n');
    const old = stat('index.md')?.isFile() ? read('index.md').text : undefined;
    if (!topic && old !== index) write('index.md', index);
  }

  const sync = (startup = false) => {
    const result = { applied: [], rejected: [] };
    try { run(startup, result); } catch (e) {
      console.error('vault', e.message);
      if (!told.has(e.message)) result.rejected.push({ file: path.basename(root), why: '저장 폴더를 읽거나 쓸 수 없어' });
      told.add(e.message);
    }
    return result;
  };

  const watch = (changed) => {
    let timer;
    const start = () => fs.watch(root, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(changed, 400); })
      .on('error', function (e) {
        console.error('vault', e.message);
        this.close();
        retry();
      });
    const retry = () => setTimeout(() => {
      try { start(); } catch (e) { console.error('vault', e.message); return retry(); }
      changed();
    }, 5000).unref();
    return start();
  };

  const addImage = (from) => {
    const ext = path.extname(from).slice(1).toLowerCase();
    const s = fs.lstatSync(from, { throwIfNoEntry: false });
    if (!IMAGE_EXT.test(ext) || !s?.isFile() || s.size > MAX_IMAGE) return null;
    const data = fs.readFileSync(from);
    const heic = ext.startsWith('hei');
    const rel = `${IMAGES}/${createHash('sha1').update(data).digest('hex').slice(0, 16)}.${heic ? 'png' : ext}`;
    const dir = path.join(sys, IMAGES), abs = path.join(sys, rel);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(abs)) {
      const tmp = path.join(dir, `.tmp-${randomUUID()}.${heic ? 'png' : ext}`);
      try {
        if (heic) execFileSync('/usr/bin/sips', ['-s', 'format', 'png', from, '--out', tmp], { timeout: 60000, stdio: 'ignore' });
        else fs.writeFileSync(tmp, data, { flag: 'wx' });
        fs.renameSync(tmp, abs);
      } catch { return null; } finally { fs.rmSync(tmp, { force: true }); }
    }
    return rel;
  };

  const inside = (dir, file) => fs.existsSync(file) && fs.realpathSync(file).startsWith(`${fs.realpathSync(dir)}${path.sep}`);
  const localize = (markdown, dir, within) => markdown.replace(
    /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)|(!\[[^\]\n]*\]\()(<[^>\n]+>|(?:[^()\s]|\([^()\s]*\))+)((?:\s+"[^"\n]*")?\))/g,
    (all, code, head, src, tail) => {
      let file = src?.replace(/^<|>$/g, '');
      if (code || /^([a-z][\w+.-]*:|[/#])/i.test(file)) return all;
      try { file = decodeURIComponent(file); } catch {}
      const from = path.resolve(dir, file);
      const rel = (!within || inside(within, from)) && addImage(from);
      return rel ? `${head}${rel}${tail}` : all;
    });

  const readImage = (name) => {
    const file = path.join(sys, IMAGES, name);
    if (!/^[\w-]+\.(png|jpe?g|gif|webp|svg)$/.test(name) || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return null;
    return fs.readFileSync(file);
  };

  return { root, sync, watch, addImage, localize, readImage, outside, place };
}

const readNote = (file) => {
  const s = fs.lstatSync(file);
  if (!s.isFile() || s.size > MAX) throw new Error('unreadable');
  return noteOf(file, new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)));
};

module.exports = { open, rootFor, wikiDir, originDir, sysDir, FOLDERS, parse, render, safe, readNote };
