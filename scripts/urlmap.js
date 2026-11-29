const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const store = require('../src/store');
const { csv, page, walk, sourceOf, holders, backup } = require('./notion');

const TABLE = path.join(__dirname, '..', 'docs', 'pm', 'url-map-28.csv');
const HEAD = ['페이지', 'URL', '근거', '상태'];
const AGENT = 'Mozilla/5.0';
const PAGE_HOSTS = ['school.programmers.co.kr', 'programmers.co.kr', 'www.codetree.ai', 'codetree.ai'];
const HAS_URL = /(^|\n)원래 URL: (\S+)/;
const ENTRY = `select c.id, c.node_id, c.answer from imports i join current_entries c on c.id = (select min(id) from entries where node_id = i.node_id)
  join current_nodes n on n.id = c.node_id where i.source = ?`;

const norm = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const bare = (s) => String(s || '').replace(/^\s*(\[[^\]]*\]\s*)+/, '').replace(/^\d+\s*[.)번]\s*/, '');
const slugOf = (url) => url.match(/(?:leetcode\.com|codetree\.ai)\/(?:[^?#]*\/)?problems\/([^/?#]+)/)?.[1] || '';
const bojOf = (url) => url.match(/acmicpc\.net\/problem\/(\d+)/)?.[1] || '';
const bojTitle = (heading) => heading.match(/\[(?:BOJ|백준)\]\s*#?(\d+)/i)?.[1] || '';
const siteTitle = (html) => {
  const raw = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i)?.[1] || html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '';
  const text = raw.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').split('|')[0].replace(/^\s*코딩테스트 연습\s*-\s*/, '');
  return bare(text.replace(/^\s*(\[[^\]]*\]\s*)?\d+번\s*\/\s*/, '')).trim();
};

assert.strictEqual(norm(bare('[LT] 1. Two Sum')), 'twosum');
assert.strictEqual(slugOf('https://leetcode.com/problems/two-sum/description/?x=1'), 'two-sum');
assert.strictEqual(bojTitle('[BOJ] 1234. 제목'), '1234');
assert.strictEqual(siteTitle('<title>코딩테스트 연습 - [PCCP 기출문제] 4번 / 수레 움직이기 | 프로그래머스 스쿨</title>'), '수레 움직이기');

function assign(pages, urls, why, status, hit) {
  const found = pages.filter((p) => !p.url).map((p) => ({ p, got: urls.free().filter((u) => hit(p, u)) }));
  const wanted = new Map();
  found.forEach(({ got }) => got.forEach((u) => wanted.set(u, (wanted.get(u) || 0) + 1)));
  for (const { p, got } of found) {
    if (got.length !== 1 || wanted.get(got[0]) !== 1) continue;
    Object.assign(p, { url: got[0], why: typeof why === 'function' ? why(got[0]) : why, status });
    urls.used.add(got[0]);
  }
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function titles(urls, failed) {
  const found = new Map();
  const boj = urls.filter(bojOf);
  for (let i = 0; i < boj.length; i += 100) {
    const part = boj.slice(i, i + 100);
    try {
      const list = JSON.parse(await get(`https://solved.ac/api/v3/problem/lookup?problemIds=${part.map(bojOf).join(',')}`));
      for (const u of part) {
        const title = list.find((x) => String(x.problemId) === bojOf(u))?.titleKo;
        if (title) found.set(u, { title, why: '백준 번호의 제목(solved.ac)' });
      }
    } catch (e) { failed.push(`solved.ac ${e.message}`); }
  }
  for (const u of urls) {
    const at = new URL(u);
    if (at.protocol !== 'https:' || !PAGE_HOSTS.includes(at.hostname)) continue;
    try {
      const title = siteTitle(await get(at.origin + at.pathname));
      if (title) found.set(u, { title, why: '문제 페이지 제목' });
    } catch (e) { failed.push(`${at.origin}${at.pathname} ${e.message}`); }
  }
  return found;
}

function lookup(dbFile, use) {
  const db = new (require('better-sqlite3'))(dbFile, { readonly: true, fileMustExist: true });
  try { return use(db.prepare(ENTRY)); } finally { db.close(); }
}

async function preview(exportDir, dbFile, table = TABLE) {
  if (fs.existsSync(table)) throw new Error(`표가 이미 있어. 덮어쓰지 않아: ${table}`);
  const root = path.resolve(exportDir);
  const files = walk(root);
  const small = (f) => fs.statSync(f).size <= 2 * 1024 * 1024;
  const rows = files.filter((f) => /_all\.csv$/i.test(f) && small(f)).map((f) => csv(fs.readFileSync(f, 'utf8')))
    .filter((r) => r[0] && '문제 제목' in r[0]).flat().filter((r) => /^https?:\/\/\S+$/i.test(r['문제 제목']));
  const all = lookup(dbFile, (entry) => files.filter((f) => /\.md$/i.test(f) && small(f)).sort().map((file) => {
    const rel = path.relative(root, file);
    const source = sourceOf(rel);
    const name = source === rel.normalize('NFC') ? source : path.basename(file).normalize('NFC');
    return { name, answer: entry.get(source)?.answer, ...page(fs.readFileSync(file, 'utf8')) };
  }));
  const has = all.filter((p) => HAS_URL.test(p.answer || ''));
  const pages = all.filter((p) => p.answer !== undefined && !HAS_URL.test(p.answer))
    .map((p) => ({ ...p, heading: p.heading || p.name.replace(/( [0-9a-f]{32})?\.md$/i, '') }));
  const urls = {
    used: new Set(has.map((p) => p.answer.match(HAS_URL)[2])),
    free: () => rows.map((r) => r['문제 제목']).filter((u) => !urls.used.has(u)),
  };

  assign(pages, urls, '말머리·번호를 뗀 제목 = 주소의 문제 이름', '확실', (p, u) => norm(slugOf(u)).length >= 4 && norm(slugOf(u)) === norm(bare(p.heading)));
  assign(pages, urls, '제목의 백준 번호', '확실', (p, u) => !!bojOf(u) && bojOf(u) === bojTitle(p.heading));
  const failed = [];
  const looked = await titles(urls.free(), failed);
  assign(pages, urls, (u) => looked.get(u).why, '확실', (p, u) => !!norm(looked.get(u)?.title) && norm(looked.get(u).title) === norm(bare(p.heading)));
  const row = new Map(rows.map((r) => [r['문제 제목'], r]));
  const same = (keys) => (p, u) => keys.every((k) => p.props[k] && p.props[k] === row.get(u)[k]);
  assign(pages, urls, '속성(알고리즘·틀린이유·풀이날짜) 일치', '후보', same(['알고리즘', '틀린이유', '풀이날짜']));
  assign(pages, urls, '속성(알고리즘·풀이날짜) 일치', '후보', same(['알고리즘', '풀이날짜']));
  assign(pages, urls, '본문의 함수 이름 = 주소의 문제 이름', '후보', (p, u) => {
    const slug = norm(slugOf(u));
    return slug.length >= 6 && [...p.body.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].some((m) => norm(m[1]) === slug);
  });

  const cell = (v) => `"${String(v || '').replace(/"/g, '""')}"`;
  const lines = pages.map((p) => [p.name, p.url, p.why, p.status || '없음']);
  fs.writeFileSync(table, `\uFEFF${[HEAD, ...lines].map((l) => l.map(cell).join(',')).join('\n')}\n`, { flag: 'wx' });
  const count = (s) => lines.filter((l) => l[3] === s).length;
  const by = {};
  lines.filter((l) => l[2]).forEach((l) => { by[`${l[3]} · ${l[2]}`] = (by[`${l[3]} · ${l[2]}`] || 0) + 1; });
  return {
    표: table, 'md 페이지': all.length, '이미 URL이 있음': has.length, 'DB에서 노트를 찾지 못해 표에서 뺌': all.filter((p) => p.answer === undefined).length,
    '표의 행': lines.length, 확실: count('확실'), 후보: count('후보'), 없음: count('없음'), 근거별: by, '조회 실패': failed,
  };
}

function apply(table, dbFile) {
  const rows = csv(fs.readFileSync(table, 'utf8'));
  if (!rows.length || !HEAD.every((k) => k in rows[0])) throw new Error(`표의 첫 줄은 ${HEAD.join(',')} 이어야 해.`);
  if (!fs.existsSync(dbFile)) throw new Error('DB 파일이 없어.');
  if (holders(dbFile)) throw new Error('DB를 쓰는 프로그램이 있어. 앱을 끄고 다시 실행해.');
  const found = lookup(dbFile, (entry) => rows.map((r) => entry.get(sourceOf(r['페이지']))));
  const saved = backup(dbFile);
  const db = store.open(dbFile);
  const added = [], skipped = { '확실이 아님': 0, 'URL 형식이 아님': [], '노트를 찾지 못함': [], '이미 URL이 있음': 0 };
  db.vault.apply(() => rows.forEach((r, i) => {
    if (r['상태'] !== '확실') return skipped['확실이 아님']++;
    if (!/^https?:\/\/\S+$/i.test(r.URL)) return skipped['URL 형식이 아님'].push(r['페이지']);
    const old = found[i] && db.getTimeline(found[i].node_id).find((e) => e.id === found[i].id);
    if (!old) return skipped['노트를 찾지 못함'].push(r['페이지']);
    if (HAS_URL.test(old.answer)) return skipped['이미 URL이 있음']++;
    db.editEntry(old.id, { question: old.question, answer: `원래 URL: ${r.URL}\n\n${old.answer}` });
    added.push(r['페이지']);
  }));
  return { 백업: saved, '표의 행': rows.length, 붙임: added.length, 건너뜀: skipped };
}

module.exports = { preview, apply };

if (require.main === module) {
  const [command, ...args] = process.argv.slice(2);
  (async () => {
    if (command === 'preview' && args.length >= 2) return preview(...args);
    if (command === 'apply' && args.length === 2) return apply(...args);
    throw new Error('쓰는 법: urlmap.js preview <Export 폴더> <DB 파일> [표] | urlmap.js apply <표> <DB 파일>');
  })().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
