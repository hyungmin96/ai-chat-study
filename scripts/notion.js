const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const store = require('../src/store');
const vaults = require('../src/vault');

const REAL = path.join(os.homedir(), 'Library', 'Application Support', 'ai-chat-study');
const TOP = '코딩문제';
const PROPS = ['알고리즘', '틀린이유', '풀이날짜', '1차 복습(+1)', '2차 복습(+7)', '3차 복습(+30)', '담당자', '마감일', '상태'];
const TUPLE = PROPS.slice(0, 4);

function csv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += c; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { rows.push([...row, cell]); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head = [], ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

function quote(markdown) {
  const out = [];
  let indent = null, held = [];
  for (const line of markdown.split('\n')) {
    const t = line.trim();
    if (indent === null && t === '<aside>') indent = line.slice(0, line.indexOf('<'));
    else if (indent !== null && t === '</aside>') {
      const inner = held.join('\n').replace(/^\s*\n|\n\s*$/g, '').split('\n');
      out.push(...inner.map((l) => `${indent}> ${l.startsWith(indent) ? l.slice(indent.length) : l.trim()}`.trimEnd()), '');
      indent = null;
      held = [];
    } else (indent === null ? out : held).push(line);
  }
  if (indent !== null) out.push(`${indent}<aside>`, ...held);
  return out.join('\n');
}

function page(text) {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const heading = lines[0]?.match(/^# (.+)$/)?.[1].trim();
  let i = heading ? 1 : 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const props = {};
  for (; i < lines.length; i++) {
    const key = PROPS.find((k) => lines[i].startsWith(`${k}: `));
    if (!key) break;
    props[key] = lines[i].slice(key.length + 2).trim();
  }
  return { heading, props, body: lines.slice(i).join('\n').replace(/^\n+/, '').trimEnd() };
}

function titleOf(heading) {
  if (!/^https?:\/\/\S+$/i.test(heading)) return heading;
  const url = new URL(heading);
  const parts = url.pathname.split('/').filter(Boolean);
  const host = url.hostname.replace(/^www\./, '');
  const after = parts[parts.indexOf('problems') + 1];
  const last = (parts.includes('problems') && after) || parts.filter((p) => !['description', 'introduction'].includes(p)).at(-1) || '';
  if (host === 'acmicpc.net' && /^\d+$/.test(last)) return `백준 ${last}`;
  if (host === 'codetree.ai') return `코드트리 ${last}`;
  return `${host} ${last}`.trim();
}

function match(pages, rows) {
  const free = new Set(rows.filter((r) => /^https?:\/\//i.test(r['문제 제목'])));
  const take = (p, found) => {
    if (p.url || found.length !== 1) return;
    p.url = found[0]['문제 제목'];
    free.delete(found[0]);
  };
  const alnum = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const p of pages) {
    take(p, [...free].filter((r) => p.body.split(/[\s()<>\[\]]+/).includes(r['문제 제목'])));
    const heading = p.heading || '';
    take(p, [...free].filter((r) => {
      const url = r['문제 제목'];
      const boj = url.match(/acmicpc\.net\/problem\/(\d+)/)?.[1];
      if (boj) return heading === boj || new RegExp(`(백준|BOJ)\\s*#?${boj}(?!\\d)`, 'i').test(heading);
      const slug = alnum(url.match(/leetcode\.com\/problems\/([^/?#]+)/)?.[1] || '');
      return slug.length >= 4 && slug === alnum(heading);
    }));
  }
  const key = (o) => JSON.stringify(TUPLE.map((k) => o[k] || ''));
  for (const p of pages) {
    if (!p.props['풀이날짜'] && !p.props['틀린이유']) continue;
    if (pages.filter((o) => key(o.props) === key(p.props)).length === 1) {
      const same = rows.filter((r) => key(r) === key(p.props));
      take(p, same.length === 1 && free.has(same[0]) ? same : []);
    }
  }
}

function walk(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out);
    else if (d.isFile()) out.push(p);
  }
  return out;
}

const sourceOf = (name) => path.basename(name).match(/([0-9a-f]{32})\.md$/i)?.[1] || name.normalize('NFC');

function holders(file) {
  try { return execFileSync('/usr/sbin/lsof', ['-t', '--', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) {
    if (e.status === 1) return '';
    throw e;
  }
}

function backup(file) {
  const to = `${file}.bak-${new Date().toISOString().replace(/\D/g, '')}`;
  const raw = new (require('better-sqlite3'))(file, { fileMustExist: true });
  try { raw.prepare('vacuum into ?').run(to); } finally { raw.close(); }
  return to;
}

function run(exportDir, dbFile) {
  const root = path.resolve(exportDir);
  const files = walk(root);
  const small = (f) => fs.statSync(f).size <= 2 * 1024 * 1024;
  const pages = files.filter((f) => /\.md$/i.test(f) && small(f)).sort().map((file) => ({
    file,
    source: sourceOf(path.relative(root, file)),
    ...page(fs.readFileSync(file, 'utf8')),
  }));
  const rows = files.filter((f) => /_all\.csv$/i.test(f) && small(f)).map((f) => csv(fs.readFileSync(f, 'utf8')))
    .filter((r) => r[0] && '문제 제목' in r[0]).flat();
  if (!pages.length) throw new Error('md 파일을 찾지 못했어.');
  match(pages, rows);

  const exists = fs.existsSync(dbFile);
  if (exists && holders(dbFile)) throw new Error('DB를 쓰는 프로그램이 있어. 앱을 끄고 다시 실행해.');
  const saved = exists ? backup(dbFile) : null;
  const db = store.open(dbFile);
  const real = fs.realpathSync(dbFile).toLowerCase().startsWith(`${REAL.toLowerCase()}${path.sep}`);
  const vaultDir = process.env.APP_VAULT || (real ? path.join(os.homedir(), 'Documents', 'ai-chat-study') : path.join(path.dirname(path.resolve(dbFile)), 'vault'));
  const vault = vaults.open(vaultDir, db);
  const done = db.vault.imported();
  const empty = [], added = [];
  db.vault.apply(() => {
    const titles = new Set(db.listMap().nodes.map((n) => n.title));
    const fresh = [];
    for (const p of pages) {
      if (done.has(p.source)) continue;
      const content = vault.localize(quote(p.body), path.dirname(p.file), root);
      const answer = [p.url && `원래 URL: ${p.url}`, Object.entries(p.props).map(([k, v]) => `- ${k}: ${v}`).join('\n'), content].filter(Boolean).join('\n\n');
      const base = titleOf(p.heading || path.basename(p.file).replace(/( [0-9a-f]{32})?\.md$/i, '').normalize('NFC'));
      if (!answer) { empty.push(base); continue; }
      let title = base;
      for (let i = 2; titles.has(title); i++) title = `${base} (${i})`;
      titles.add(title);
      const first = (p.props['알고리즘'] || '').split(',')[0].trim();
      fresh.push({ source: p.source, title, answer, kind: (first === '투포인터' ? '투 포인터' : first).slice(0, 30).trim() });
    }
    const groupFor = (name, parent) => {
      const known = db.listMap().groups.find((g) => g.name === name);
      if (!known) return db.addGroup(name, parent);
      if (known.parent === parent || !parent) return name;
      return groupFor(`${name.slice(0, 30 - parent.length - 3)} (${parent})`, parent);
    };
    let top = Math.max(0, ...db.listMap().nodes.map((n) => n.y ?? 0)) + 1500;
    let column = 0, height = 0;
    const kinds = [...new Set(fresh.map((f) => f.kind))].sort();
    if (fresh.length) groupFor(TOP, '');
    for (const kind of kinds) {
      const group = kind && kind !== TOP ? groupFor(kind, TOP) : TOP;
      const mine = fresh.filter((f) => f.kind === kind);
      const items = mine.map((f, i) => ({ title: f.title, answer: f.answer, x: column * 1700 + (i % 6) * 220, y: top + Math.floor(i / 6) * 200 }));
      db.importNotes(items, group).forEach((id, i) => { db.vault.mark(mine[i].source, id); added.push(id); });
      height = Math.max(height, Math.ceil(mine.length / 6) * 200);
      if (++column === 4) { column = 0; top += height + 400; height = 0; }
    }
  });
  const urls = rows.filter((r) => /^https?:\/\//i.test(r['문제 제목'])).length;
  const matched = pages.filter((p) => p.url).length;
  return {
    백업: saved, 저장폴더: vaultDir, 'md 페이지': pages.length, 'CSV 행': rows.length, '새로 넣음': added.length,
    '이미 넣어서 건너뜀': pages.filter((p) => done.has(p.source)).length, '빈 페이지라 건너뜀': empty,
    'CSV의 URL 행': urls, 'URL을 붙인 페이지': matched, 'URL 없는 페이지': pages.length - matched, '짝이 없어 넣지 않은 URL 행': urls - matched,
  };
}

module.exports = { csv, quote, page, titleOf, match, run, walk, sourceOf, holders, backup };

if (require.main === module) {
  const [exportDir, dbFile] = process.argv.slice(2);
  try {
    if (!exportDir || !dbFile) throw new Error('쓰는 법: notion.js <Export 폴더> <DB 파일>');
    console.log(JSON.stringify(run(exportDir, dbFile), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
