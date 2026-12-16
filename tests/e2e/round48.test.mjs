import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT, sandbox, withApp, sql, until, sleep, Q1, A1, reply, setResponses, calls, ask, useSonnet } from './helpers.mjs';

const O = { timeout: 120000 };
const dirs = [];
const GROUPS = ['업무', '기술', '자료', '성향'];
const PNG64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const TOPIC = [{ path: 'connection pool.md', folder: '기술' }, { path: '네트워크/HSM 방화벽 신청.md', folder: '업무' }];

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

test('T149 기본 저장 위치는 base_data/wiki이고 그룹 없음은 자료다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const knowledge = path.join(ROOT, 'knowledge');
  const before = stamp(knowledge);
  await withApp(sb, async (page) => {
    const id = await saveMonstera(page);
    const files = await until(() => (notes(wiki).length ? notes(wiki) : false), '지식 파일이 생기지 않았다', 5000);
    assert.deepEqual(files, [path.join('자료', '몬스테라 물주기.md')]);
    const text = fs.readFileSync(path.join(wiki, files[0]), 'utf8');
    assert.ok(text.includes(`id: ${id}`), 'id 줄이 없다');
    assert.ok(text.includes(A1), '답 본문이 없다');
    assert.ok(!fs.readdirSync(wiki).some((f) => f.endsWith('.md')), 'wiki 최상위에 .md가 있다');
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === '몬스테라 물주기')?.label, '자료');
  }, DEFAULT(sb));
  assert.ok(fs.existsSync(path.join(sb.dir, 'user', 'knowledge.db')), 'DB가 임시 userData에 없다');
  assert.ok(!fs.existsSync(path.join(sb.dir, 'Documents', 'ai-chat-study')), '옛 경로가 생겼다');
  assert.equal(stamp(knowledge), before, 'ROOT/knowledge가 바뀌었다');
});

test('T150 wiki 밖 기존 지식을 분류해 네 폴더로 옮긴다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  seedWiki(wiki);
  seedDeploy(wiki);
  setResponses(sb, [{ match: '[주제 폴더 분류]', result: { items: TOPIC } }]);
  await withApp(sb, async (page) => {
    const map = await until(async () => {
      const m = await listMap(page);
      return m.nodes.length >= 3 && m;
    }, '노드가 생기지 않았다', 10000);
    await until(() => fs.existsSync(path.join(wiki, '기술', 'connection pool.md')) && fs.existsSync(path.join(wiki, '업무', 'HSM 방화벽 신청.md')), '분류 뒤 파일이 옮겨지지 않았다', 10000);
    const label = (t) => map.nodes.find((n) => n.title === t)?.label;
    assert.equal(label('connection pool'), '기술');
    assert.equal(label('HSM 방화벽 신청'), '업무');
    assert.equal(label('배포 절차'), '업무');
    assert.ok(map.groups.every((g) => GROUPS.includes(g.name)), '네 폴더 밖 그룹이 있다');
    const text = fs.readFileSync(path.join(wiki, '기술', 'connection pool.md'), 'utf8');
    assert.ok(/^id: /m.test(text), 'id 줄이 없다');
    for (const line of ['# connection pool', '커넥션을 미리 만들어 두고 재사용한다.', '최대 개수를 넘으면 기다린다.']) assert.ok(text.includes(line), `원래 줄이 없다: ${line}`);
    assert.ok(fs.readFileSync(path.join(wiki, '업무', 'HSM 방화벽 신청.md'), 'utf8').includes('신청서에 IP와 포트를 적는다.'));
    assert.ok(!fs.existsSync(path.join(wiki, 'connection pool.md')), '원본이 wiki 최상위에 남았다');
    assert.ok(!fs.existsSync(path.join(wiki, '네트워크')), '네트워크 폴더가 남았다');
    assert.ok(!fs.existsSync(path.join(wiki, '.trash')) && !fs.existsSync(path.join(wiki, '_images')), 'wiki 아래 .trash·_images가 있다');
    assert.ok(trashText(sb).includes('커넥션을 미리 만들어 두고 재사용한다.'), '.trash에 원본이 없다');
    const cls = classifyCalls(sb);
    assert.equal(cls.length, 1);
    const args = cls[0].args.join('\n');
    assert.ok(args.includes('connection pool.md') && args.includes('네트워크/HSM 방화벽 신청.md'), '분류 대상 경로가 빠졌다');
    assert.ok(!args.includes('배포 절차.md'), '네 폴더 안 파일이 분류 대상이 됐다');
    const notices = await page.evaluate(() => window.api.vaultNotices());
    assert.equal(notices.rejected.length, 0);
  }, DEFAULT(sb));
});

test('T151 wiki 밖에서 고친 파일이 앱 DB에 반영된다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const db = path.join(sb.dir, 'user', 'knowledge.db');
  seedWiki(wiki);
  seedDeploy(wiki);
  setResponses(sb, [{ match: '[주제 폴더 분류]', result: { items: TOPIC } }]);
  await withApp(sb, async (page) => {
    const file = path.join(wiki, '기술', 'connection pool.md');
    await until(() => fs.existsSync(file), '분류 뒤 파일이 옮겨지지 않았다', 10000);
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
    await until(() => notes(wiki).length > 0, '지식 파일이 생기지 않았다', 5000);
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
    await until(() => notes(wiki).length > 0, '지식 파일이 생기지 않았다', 5000);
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

test('T157 채팅 답이 고른 폴더로 저장된다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const q = '커넥션 풀 크기는 얼마로 잡아요?';
  setResponses(sb, [{ match: q, ...reply('동시 요청 수에 맞춰 10개로 시작한다.', { title: '커넥션 풀 크기', folder: '기술' }) }]);
  await withApp(sb, async (page) => {
    await page.evaluate(() => localStorage.setItem('autoRec', 'false'));
    await page.reload();
    await page.locator('#q').waitFor();
    await useSonnet(page);
    await ask(page, q);
    const files = await until(() => (notes(wiki).length ? notes(wiki) : false), '지식 파일이 생기지 않았다', 5000);
    assert.deepEqual(files, [path.join('기술', '커넥션 풀 크기.md')]);
    assert.ok(fs.readFileSync(path.join(wiki, files[0]), 'utf8').includes('동시 요청 수에 맞춰 10개로 시작한다.'));
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === '커넥션 풀 크기')?.label, '기술');
    assert.equal(classifyCalls(sb).length, 0);
    const asks = calls(sb).filter((c) => c.args.join('\n').includes(q));
    assert.equal(asks.length, 1);
    const a = asks[0].args.join('\n');
    for (const w of ['"folder"', '업무', '기술', '자료', '성향']) assert.ok(a.includes(w), `프롬프트에 없다: ${w}`);
  }, DEFAULT(sb));
});

test('T158 채팅 폴더 값이 틀리거나 없으면 자료다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  setResponses(sb, [
    { match: '질문 나', ...reply('답 나', { title: '제목 나' }) },
    { match: '질문 가', ...reply('답 가', { title: '제목 가', folder: '네트워크' }) },
  ]);
  await withApp(sb, async (page) => {
    await ask(page, '질문 가');
    await ask(page, '질문 나');
    await until(() => notes(wiki).length === 2, '파일 2개가 생기지 않았다', 5000);
    assert.deepEqual(notes(wiki).sort(), [path.join('자료', '제목 가.md'), path.join('자료', '제목 나.md')]);
    assert.ok(!fs.existsSync(path.join(wiki, '네트워크')), '네트워크 폴더가 생겼다');
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === '제목 가')?.label, '자료');
    assert.equal(map.nodes.find((n) => n.title === '제목 나')?.label, '자료');
  }, DEFAULT(sb));
});

test('T159 분류가 실패하면 파일을 두고 다음 시작 때 다시 분류한다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  seedWiki(wiki);
  const conn = fs.readFileSync(path.join(wiki, 'connection pool.md'), 'utf8');
  const hsm = fs.readFileSync(path.join(wiki, '네트워크', 'HSM 방화벽 신청.md'), 'utf8');
  setResponses(sb, [{ match: '[주제 폴더 분류]', raw: '', exit: 1 }]);
  await withApp(sb, async (page) => {
    await sleep(3000);
    const map = await listMap(page);
    assert.equal(fs.readFileSync(path.join(wiki, 'connection pool.md'), 'utf8'), conn);
    assert.equal(fs.readFileSync(path.join(wiki, '네트워크', 'HSM 방화벽 신청.md'), 'utf8'), hsm);
    assert.ok(!map.nodes.some((n) => ['connection pool', 'HSM 방화벽 신청'].includes(n.title)), '실패한 파일이 노드가 됐다');
    assert.ok(!fs.existsSync(path.join(wiki, '기술')) && !fs.existsSync(path.join(wiki, '업무')), '네 폴더가 생겼다');
    assert.ok(!trashText(sb).includes('커넥션을 미리 만들어 두고 재사용한다.') && !trashText(sb).includes('신청서에 IP와 포트를 적는다.'), '실패한 파일이 .trash로 옮겨졌다');
  }, DEFAULT(sb));
  setResponses(sb, [{ match: '[주제 폴더 분류]', result: { items: TOPIC } }]);
  await withApp(sb, async (page) => {
    await until(() => fs.existsSync(path.join(wiki, '기술', 'connection pool.md')) && fs.existsSync(path.join(wiki, '업무', 'HSM 방화벽 신청.md')), '다음 시작에서 분류되지 않았다', 10000);
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === 'connection pool')?.label, '기술');
    assert.equal(map.nodes.find((n) => n.title === 'HSM 방화벽 신청')?.label, '업무');
    assert.equal(classifyCalls(sb).length, 1);
  }, DEFAULT(sb));
});

test('T160 분류 응답 값이 틀리면 자료로 둔다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  seedWiki(wiki);
  setResponses(sb, [{ match: '[주제 폴더 분류]', result: { items: [{ path: 'connection pool.md', folder: '네트워크' }] } }]);
  await withApp(sb, async (page) => {
    await until(() => fs.existsSync(path.join(wiki, '자료', 'connection pool.md')) && fs.existsSync(path.join(wiki, '자료', 'HSM 방화벽 신청.md')), '자료 폴더로 옮겨지지 않았다', 10000);
    assert.ok(!fs.existsSync(path.join(wiki, 'connection pool.md')), '원본이 wiki 최상위에 남았다');
    assert.ok(!fs.existsSync(path.join(wiki, '네트워크')), '네트워크 폴더가 생겼다');
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === 'connection pool')?.label, '자료');
    assert.equal(map.nodes.find((n) => n.title === 'HSM 방화벽 신청')?.label, '자료');
    const notices = await page.evaluate(() => window.api.vaultNotices());
    assert.equal(notices.rejected.length, 0);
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
  seedDeploy(wiki);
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
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  const base = path.join(sb.dir, 'Documents', 'base_data_sys', 'ai-chat-study');
  const trashName = '1700000000000-abcd1234-옛.md';
  const img = '0123456789abcdef.png';
  fs.mkdirSync(path.join(wiki, '.trash'), { recursive: true });
  fs.mkdirSync(path.join(wiki, '_images'), { recursive: true });
  fs.writeFileSync(path.join(wiki, '.trash', trashName), '# 옛\n\n지운 글\n');
  fs.writeFileSync(path.join(wiki, '_images', img), Buffer.from(PNG64, 'base64'));
  await withApp(sb, async (page) => {
    await sleep(2000);
    assert.equal(fs.readFileSync(path.join(base, '.trash', trashName), 'utf8'), '# 옛\n\n지운 글\n');
    assert.ok(fs.readFileSync(path.join(base, '_images', img)).equals(Buffer.from(PNG64, 'base64')), '그림이 옮겨지지 않았다');
    assert.ok(!fs.existsSync(path.join(wiki, '.trash')) && !fs.existsSync(path.join(wiki, '_images')), 'wiki 아래 옛 폴더가 남았다');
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

test('T163 그룹은 네 폴더뿐이다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  await withApp(sb, async (page) => {
    const id = await saveMonstera(page);
    await until(() => fs.existsSync(path.join(wiki, '자료', '몬스테라 물주기.md')), '자료 폴더에 파일이 없다', 5000);
    await page.evaluate((i) => window.api.label([i], '기술'), id);
    await until(() => fs.existsSync(path.join(wiki, '기술', '몬스테라 물주기.md')) && !fs.existsSync(path.join(wiki, '자료', '몬스테라 물주기.md')), '기술 폴더로 옮겨지지 않았다', 5000);
    await page.evaluate((i) => window.api.label([i], '네트워크').catch(() => 'err'), id);
    await sleep(1000);
    assert.ok(fs.existsSync(path.join(wiki, '기술', '몬스테라 물주기.md')), '네트워크 지정으로 파일이 바뀌었다');
    assert.ok(!fs.existsSync(path.join(wiki, '네트워크')), 'wiki/네트워크가 생겼다');
    assert.equal(notes(wiki).length, 1);
    assert.ok(notes(wiki).every((f) => f.split(path.sep).length === 2 && GROUPS.includes(f.split(path.sep)[0])), '네 폴더 밖에 지식이 있다');
    const map = await listMap(page);
    assert.equal(map.nodes.find((n) => n.title === '몬스테라 물주기')?.label, '기술');
  }, DEFAULT(sb));
});

test('T164 id 있는 지식이 wiki 하위 폴더에 있어도 한 번만 옮긴다', O, async () => {
  guard();
  const sb = box();
  const wiki = path.join(sb.dir, 'Documents', 'base_data', 'wiki');
  let id;
  await withApp(sb, async (page) => {
    id = await saveMonstera(page);
    await until(() => fs.existsSync(path.join(wiki, '자료', '몬스테라 물주기.md')), '1차 저장 파일이 없다', 5000);
  }, DEFAULT(sb));
  fs.mkdirSync(path.join(wiki, 'wiki'), { recursive: true });
  fs.renameSync(path.join(wiki, '자료', '몬스테라 물주기.md'), path.join(wiki, 'wiki', '몬스테라 물주기.md'));
  setResponses(sb, [{ match: '[주제 폴더 분류]', result: { items: [{ path: 'wiki/몬스테라 물주기.md', folder: '성향' }] } }]);
  await withApp(sb, async (page) => {
    await until(() => fs.existsSync(path.join(wiki, '성향', '몬스테라 물주기.md')), '성향 폴더로 옮겨지지 않았다', 10000);
    const text = fs.readFileSync(path.join(wiki, '성향', '몬스테라 물주기.md'), 'utf8');
    assert.ok(text.includes(`id: ${id}`), '1차 저장의 id 줄이 없다');
    assert.ok(text.includes(A1), '답 본문이 없다');
    assert.ok(!fs.existsSync(path.join(wiki, 'wiki')), 'wiki/wiki가 남았다');
    const map = await listMap(page);
    const hits = map.nodes.filter((n) => n.title === '몬스테라 물주기');
    assert.equal(hits.length, 1, '노드가 중복됐다');
    assert.equal(hits[0].label, '성향');
    const cls = classifyCalls(sb);
    assert.equal(cls.length, 1);
    assert.ok(cls[0].args.join('\n').includes('wiki/몬스테라 물주기.md'));
    const notices = await page.evaluate(() => window.api.vaultNotices());
    assert.equal(notices.rejected.length, 0);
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
