import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, sandbox, withApp, sql, until, sleep, Q1, A1, calls } from './helpers.mjs';

const O = { timeout: 120000 };
const dirs = [];
const PNG64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

after(() => {
  for (const d of dirs) if (d.startsWith(os.tmpdir())) fs.rmSync(d, { recursive: true, force: true });
});

const box = () => {
  const sb = sandbox();
  dirs.push(sb.dir);
  return sb;
};

const DEFAULT = (sb) => ({ HOME: sb.dir, APP_DB: undefined, APP_VAULT: undefined, APP_PROFILE_DIR: undefined });

function guard() {
  const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  const src = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n');
  const code = main + src;
  assert.ok(!/getPath\(\s*['"](documents|home)['"]/.test(code), '안전 확인 실패: main.js·src가 documents·home 경로를 읽는다');
  assert.ok(!/\badopt\b/.test(code), '안전 확인 실패: adopt가 남아 있다');
  assert.ok(!main.includes('ai-chat-study'), '안전 확인 실패: main.js가 옛 경로 ai-chat-study를 쓴다');
  assert.ok(/homedir\(/.test(code), '안전 확인 실패: homedir 기준 경로가 없다');
  assert.ok(!code.includes('/Users/'), '안전 확인 실패: 코드에 /Users/ 경로가 있다');
}

const walk = (dir, rel = '') => (!fs.existsSync(dir) ? [] : fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name), path.join(rel, d.name)) : [path.join(rel, d.name)])));
const notes = (dir) => walk(dir).filter((f) => f.endsWith('.md') && f !== 'index.md' && !f.split(path.sep).some((s) => s === '.trash' || s === '_images'));
const stamp = (dir) => walk(dir).map((f) => `${f}:${fs.statSync(path.join(dir, f)).mtimeMs}`).join('\n');
const trashText = (sb) => { const t = path.join(sb.dir, 'Documents', 'base_data_sys', 'ai-chat-study', '.trash'); return walk(t).map((f) => fs.readFileSync(path.join(t, f), 'utf8')).join('\n'); };
const classifyCalls = (sb) => calls(sb).filter((c) => c.args.join('\n').includes('[주제 폴더 분류]'));
const saveMonstera = (page) => page.evaluate(([q, a]) => window.api.save({ mode: 'new', targetId: null, title: '몬스테라 물주기', question: q, answer: a, situation: '실내' }), [Q1, A1]);
const listMap = (page) => page.evaluate(() => window.api.listMap());

function seedWiki(wiki) {
  fs.mkdirSync(path.join(wiki, '네트워크'), { recursive: true });
  fs.writeFileSync(path.join(wiki, 'connection pool.md'), '# connection pool\n\n커넥션을 미리 만들어 두고 재사용한다.\n최대 개수를 넘으면 기다린다.\n');
  fs.writeFileSync(path.join(wiki, '네트워크', 'HSM 방화벽 신청.md'), '# HSM 방화벽 신청\n\n신청서에 IP와 포트를 적는다.\n');
}

function seedDeploy(wiki) {
  fs.mkdirSync(path.join(wiki, '업무'), { recursive: true });
  fs.writeFileSync(path.join(wiki, '업무', '배포 절차.md'), '# 배포 절차\n\n점검 공지 후 배포한다.\n');
}

test('T149 기본 저장 위치는 base_data/origin이고 폴더 없이 최상위에 둔다', O, async () => {
  guard();
  const sb = box();
  const origin = path.join(sb.dir, 'Documents', 'base_data', 'origin');
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const knowledge = path.join(ROOT, 'knowledge');
  const before = stamp(knowledge);
  await withApp(sb, async (page) => {
    const id = await saveMonstera(page);
    const files = await until(() => (notes(origin).length ? notes(origin) : false), '지식 파일이 생기지 않았다', 5000);
    assert.deepEqual(files, ['몬스테라 물주기.md']);
    const text = fs.readFileSync(path.join(origin, files[0]), 'utf8');
    assert.ok(text.includes(`id: ${id}`), 'id 줄이 없다');
    assert.ok(text.includes(A1), '답 본문이 없다');
    assert.ok(!fs.existsSync(wiki), 'wiki가 생겼다');
    const map = await listMap(page);
    assert.ok(!map.nodes.find((n) => n.title === '몬스테라 물주기')?.label, '그룹이 붙었다');
  }, DEFAULT(sb));
  assert.ok(fs.existsSync(path.join(sb.dir, 'user', 'knowledge.db')), 'DB가 임시 userData에 없다');
  assert.ok(!fs.existsSync(path.join(sb.dir, 'Documents', 'ai-chat-study')), '옛 경로가 생겼다');
  assert.equal(stamp(knowledge), before, 'ROOT/knowledge가 바뀌었다');
});

test('T151 origin 밖에서 고친 파일이 앱 DB에 반영된다', O, async () => {
  guard();
  const sb = box();
  const origin = path.join(sb.dir, 'Documents', 'base_data', 'origin');
  const db = path.join(sb.dir, 'user', 'knowledge.db');
  seedWiki(origin);
  await withApp(sb, async (page) => {
    const file = path.join(origin, 'connection pool.md');
    await until(() => /^id: /m.test(fs.readFileSync(file, 'utf8')), '앱이 파일을 지식으로 읽지 않았다', 10000);
    fs.appendFileSync(file, '풀 크기는 10이다.\n');
    await until(() => sql(db, "select e.answer from current_entries e join nodes n on n.id = e.node_id where n.title = 'connection pool'").out.includes('풀 크기는 10이다.'), '수정이 앱 DB에 반영되지 않았다', 5000);
    const notices = await page.evaluate(() => window.api.vaultNotices());
    assert.equal(notices.rejected.length, 0);
  }, DEFAULT(sb));
});

test('T152 사용자 wiki/index.md를 앱이 덮어쓰지 않는다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const index = path.join(wiki, 'index.md');
  const body = '# base_data 색인\n\n- 사용자 색인 문장\n';
  fs.mkdirSync(wiki, { recursive: true });
  fs.writeFileSync(index, body);
  await withApp(sb, async (page) => {
    await saveMonstera(page);
    await until(() => notes(path.join(sb.dir, 'Documents', 'base_data', 'origin')).length > 0, '지식 파일이 생기지 않았다', 5000);
    await sleep(1000);
    assert.equal(fs.readFileSync(index, 'utf8'), body);
    const map = await listMap(page);
    assert.ok(!map.nodes.some((n) => n.title === 'base_data 색인'));
  }, DEFAULT(sb));
});

test('T153 기본 경로에서 wiki/index.md를 새로 만들지 않는다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  fs.mkdirSync(wiki, { recursive: true });
  await withApp(sb, async (page) => {
    await saveMonstera(page);
    await until(() => notes(path.join(sb.dir, 'Documents', 'base_data', 'origin')).length > 0, '지식 파일이 생기지 않았다', 5000);
    await sleep(1000);
  }, DEFAULT(sb));
  assert.ok(!fs.existsSync(path.join(wiki, 'index.md')), 'index.md가 생겼다');
});

test('T154 APP_DB 지정 시 vault는 dirname(APP_DB)/vault에 그대로 쓴다', O, async () => {
  const sb = box();
  const vault = path.join(sb.dir, 'vault');
  await withApp(sb, async (page) => {
    await saveMonstera(page);
    await until(() => notes(vault).length > 0, '지식 파일이 생기지 않았다', 5000);
    assert.equal(notes(vault).length, 1);
    const index = await until(() => fs.existsSync(path.join(vault, 'index.md')) && fs.readFileSync(path.join(vault, 'index.md'), 'utf8'), 'index.md가 생기지 않았다', 5000);
    assert.ok(index.includes('- [[몬스테라 물주기]]'));
    assert.ok(fs.readFileSync(path.join(vault, notes(vault)[0]), 'utf8').includes(A1));
    assert.ok(!fs.existsSync(path.join(sb.dir, 'home', 'Documents', 'base_data')));
    assert.ok(!fs.existsSync(path.join(sb.dir, 'home', 'Documents', 'base_data_sys')));
  }, { HOME: path.join(sb.dir, 'home'), APP_DB: sb.db, APP_VAULT: undefined });
});

test('T155 이사 코드(adopt)와 옛 경로 글자를 지운다', () => {
  const vault = createRequire(import.meta.url)(path.join(ROOT, 'src/vault.js'));
  assert.equal(Object.keys(vault).includes('adopt'), false);
  const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.ok(!main.includes('ai-chat-study'), 'main.js에 ai-chat-study가 남았다');
  assert.ok(!/\badopt\b/.test(main), 'main.js에 adopt가 남았다');
});

test('T156 옛 경로 Documents/ai-chat-study의 글은 무시한다', O, async () => {
  guard();
  const sb = box();
  const old = path.join(sb.dir, 'Documents', 'ai-chat-study');
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const oldFile = path.join(old, '옛 지식.md');
  fs.mkdirSync(old, { recursive: true });
  fs.mkdirSync(wiki, { recursive: true });
  fs.writeFileSync(oldFile, '# 옛 지식\n\n옛 내용이다.\n');
  await withApp(sb, async (page) => {
    await sleep(2000);
    const map = await listMap(page);
    assert.ok(!map.nodes.some((n) => n.title.includes('옛 지식')), '옛 지식이 지식으로 읽혔다');
    assert.deepEqual(walk(old), ['옛 지식.md']);
    assert.equal(fs.readFileSync(oldFile, 'utf8'), '# 옛 지식\n\n옛 내용이다.\n');
    assert.ok(!notes(wiki).some((f) => fs.readFileSync(path.join(wiki, f), 'utf8').includes('옛 내용이다.')), 'wiki에 옛 내용이 복사됐다');
  }, DEFAULT(sb));
});

test('T161 base-data-sync 결과 파일은 앱이 건드리지 않는다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const index = path.join(wiki, 'index.md');
  const daily = path.join(wiki, 'daily', '2026-12-15.md');
  fs.mkdirSync(path.join(wiki, 'daily'), { recursive: true });
  fs.writeFileSync(index, '# base_data 색인\n');
  fs.writeFileSync(daily, '# 2026-12-15 분석\n\n관찰 사실 한 줄\n');
  seedDeploy(path.join(sb.dir, 'Documents', 'base_data', 'origin'));
  await withApp(sb, async (page) => {
    await until(async () => (await listMap(page)).nodes.some((n) => n.title === '배포 절차'), '배포 절차 노드가 생기지 않았다', 5000);
    await sleep(1000);
    assert.equal(fs.readFileSync(index, 'utf8'), '# base_data 색인\n');
    assert.equal(fs.readFileSync(daily, 'utf8'), '# 2026-12-15 분석\n\n관찰 사실 한 줄\n');
    const map = await listMap(page);
    assert.ok(!map.nodes.some((n) => ['2026-12-15 분석', 'base_data 색인'].includes(n.title)), '결과 파일이 지식이 됐다');
    assert.equal(classifyCalls(sb).length, 0);
    assert.ok(!trashText(sb).includes('관찰 사실 한 줄'), '결과 파일이 .trash로 옮겨졌다');
  }, DEFAULT(sb));
});

test('T162 기존 .trash와 _images를 base_data_sys로 옮긴다', O, async () => {
  guard();
  const sb = box();
  const origin = path.join(sb.dir, 'Documents', 'base_data', 'origin');
  const base = path.join(sb.dir, 'Documents', 'base_data_sys', 'ai-chat-study');
  const trashName = '1700000000000-abcd1234-옛.md';
  const img = '0123456789abcdef.png';
  fs.mkdirSync(path.join(origin, '.trash'), { recursive: true });
  fs.mkdirSync(path.join(origin, '_images'), { recursive: true });
  fs.writeFileSync(path.join(origin, '.trash', trashName), '# 옛\n\n지운 글\n');
  fs.writeFileSync(path.join(origin, '_images', img), Buffer.from(PNG64, 'base64'));
  await withApp(sb, async (page) => {
    await sleep(2000);
    assert.equal(fs.readFileSync(path.join(base, '.trash', trashName), 'utf8'), '# 옛\n\n지운 글\n');
    assert.ok(fs.readFileSync(path.join(base, '_images', img)).equals(Buffer.from(PNG64, 'base64')), '그림이 옮겨지지 않았다');
    assert.ok(!fs.existsSync(path.join(origin, '.trash')) && !fs.existsSync(path.join(origin, '_images')), 'origin 아래 옛 폴더가 남았다');
    const size = await page.evaluate((src) => new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i.naturalWidth);
      i.onerror = () => rej(new Error('이미지 로드 실패'));
      i.src = src;
    }), `vaultimg://i/${img}`);
    assert.equal(size, 1);
    const map = await listMap(page);
    assert.ok(!map.nodes.some((n) => n.title.includes('옛')), '옛 글이 지식이 됐다');
  }, DEFAULT(sb));
});

test('T165 메타 줄은 저장 글에 그대로 둔다', O, async () => {
  const sb = box();
  const vault = path.join(sb.dir, 'vault');
  const answer = '카테고리: 업무\n갱신: 2026-12-16\n\n본문 한 줄이다.';
  await withApp(sb, async (page) => {
    await page.evaluate((a) => window.api.save({ mode: 'new', targetId: null, title: '메타 줄', question: '메타 질문', answer: a, situation: '' }), answer);
    await until(() => notes(vault).length > 0, '지식 파일이 생기지 않았다', 5000);
    assert.ok(fs.readFileSync(path.join(vault, notes(vault)[0]), 'utf8').includes(answer), '파일 본문이 바뀌었다');
    const db = sql(sb.db, "select e.answer from current_entries e join nodes n on n.id = e.node_id where n.title = '메타 줄'");
    assert.ok(db.out.includes(answer), 'DB 답 글이 바뀌었다');
  }, { HOME: path.join(sb.dir, 'home'), APP_DB: sb.db, APP_VAULT: undefined });
});
