// 개선 회차 18 작업 6·항목 28~34 접기·연관선 (T100~T112), T60~T62의 대체(T113~T115). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep } from './helpers.mjs';

const O = { timeout: 90000 };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const BLUE = 'rgb(111, 179, 217)';

async function withApp(fn, sb = sandbox()) {
  if (!fs.existsSync(path.join(sb.cli, 'responses.json'))) setResponses(sb, [{ raw: '', exit: 1 }]);
  const env = { ...process.env, APP_DB: sb.db, CLAUDE_BIN: FAKE, FAKE_CLI_DIR: sb.cli };
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${path.join(sb.dir, 'user')}`], cwd: ROOT, env, timeout: 30000 });
  try {
    const userData = await app.evaluate(({ app }) => app.getPath('userData'));
    assert.ok(userData.includes(path.basename(sb.dir)), `임시 userData가 아니다: ${userData}`);
    const page = await app.firstWindow();
    page.setDefaultTimeout(5000);
    await page.locator('#q').waitFor();
    await fn({ sb, app, page });
  } finally {
    await app.close().catch(() => {});
  }
}

const eq = async (read, want, msg) => {
  let got;
  await until(async () => isDeepStrictEqual(got = await read(), want), '', 5000).catch(() => {});
  assert.deepEqual(got, want, msg);
};
/** [[제목, 상위 제목?, 그룹?], ...] 순서대로 심고 지도를 연다 → {제목: id}. 그룹 ''은 상위의 그룹에서 뺀다 */
async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, parent, group] of items) {
      out[title] = await window.api.save({ mode: parent ? 'branch' : 'new', targetId: out[parent] || null, title, question: `${title} 질문`, answer: `${title} 답`, situation: '실내' });
      if (group !== undefined && group !== null) await window.api.label([out[title]], group);
    }
    return out;
  }, list);
  await reload(page);
  return ids;
}
async function reload(page) {
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
}
async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
  if ((await page.getAttribute('#chatFold', 'aria-expanded')) === 'true') await page.click('#chatFold');
  await sleep(300);
}
async function zoom(page, pct) {
  await page.fill('#zRange', String(pct));
  await sleep(250);
}
const zoomIs = (page, pct) => eq(() => page.locator('#zPct').innerText(), `${pct}%`, '배율');
const listMap = (page) => page.evaluate(() => window.api.listMap());
const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
/** 보이는 지식 원의 제목(정렬) */
const shown = (page, want, msg) => eq(async () => (await page.locator('.react-flow__node b').allInnerTexts()).sort(), [...want].sort(), msg);
/** 원·상자·이름표의 글 줄 */
const lines = async (loc) => (await loc.innerText()).split('\n').map((t) => t.trim()).filter(Boolean);
const has = (loc, want, msg) => eq(() => lines(loc), want, msg);
const group = (page, name) => page.locator(`.fold.group[data-group="${name}"]`);
const pill = (page, title) => page.locator('.fold.pill').filter({ hasText: title });
const count = (loc, n, msg) => eq(() => loc.count(), n, msg);
const mid = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const css = (loc, prop) => loc.evaluate((el, p) => getComputedStyle(el)[p], prop);
const near = (a, b, msg, d = 3) => assert.ok(Math.abs(a - b) <= d, `${msg}: ${a} ≠ ${b}`);
/** 지도 좌표의 지식 중심 {id: {x, y}} */
const centers = (page) => page.locator('.react-flow__node').evaluateAll((els) => Object.fromEntries(els.map((el) => {
  const m = new DOMMatrixReadOnly(el.style.transform);
  return [el.dataset.id, { x: m.e + el.offsetWidth / 2, y: m.f + el.offsetHeight / 2 }];
})));
async function drag(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
  await sleep(300);
}
async function search(page, text) {
  await page.click('#searchOpen');
  await page.fill('.spot input', text);
  await page.press('.spot input', 'Enter');
}
async function selectAll(page) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${MOD}+KeyA`);
}
const link = (page, ids, pairs) => page.evaluate(async (list) => {
  for (const [source, target] of list) await window.api.link({ source, target, sourceHandle: 'r', targetHandle: 'l' });
}, pairs.map(([a, b]) => [ids[a], ids[b]]));
const wins = (app) => app.windows().filter((w) => w.url().includes('node='));

const TWO = [['갑뿌리', null, '갑'], ['갑중간', '갑뿌리'], ['갑끝', '갑중간'], ['을뿌리', null, '을']];

test('T100 28 배율 단계: 70% 이상 전부, 40~70% 맨 위와 아래 n, 40% 아래 그룹 상자 (필수)', O, () => withApp(async ({ page }) => {
  await seed(page, TWO);
  const all = ['갑뿌리', '갑중간', '갑끝', '을뿌리'];
  for (const pct of [100, 70]) {
    await zoom(page, pct);
    await shown(page, all, `${pct}%`);
    await count(page.locator('.fold'), 0, `${pct}% 상자 없음`);
    await count(page.locator('.grp'), 2, `${pct}% 그룹 테두리`);
  }
  for (const pct of [69, 40]) {
    await zoom(page, pct);
    await shown(page, ['갑뿌리', '을뿌리'], `${pct}%`);
    await has(node(page, '갑뿌리'), ['갑뿌리', '아래 2'], `${pct}% 아래 n`);
    await has(node(page, '을뿌리'), ['을뿌리'], `${pct}% 하위 없음`);
    await count(page.locator('.fold'), 0, `${pct}% 상자 없음`);
    await count(page.locator('.react-flow__edge'), 0, '한쪽이 숨은 가지 선은 안 그림');
  }
  await zoom(page, 39);
  await shown(page, [], '39%');
  await has(group(page, '갑'), ['갑', '지식 3'], '갑 상자');
  await has(group(page, '을'), ['을', '지식 1'], '을 상자');
  await count(page.locator('.grp'), 0, '접히면 그룹 테두리 없음');
  await zoom(page, 100);
  await shown(page, all, '다시 100%');
  await count(page.locator('.react-flow__edge'), 2, '가지 선');
}));

test('T101 28 헷갈림: 맨 위 원에는 자기 것만, 상자에는 덩어리의 수', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, TWO);
  await page.evaluate((id) => window.api.gradeNode(id, 'unsure'), ids['갑끝']);
  await reload(page);
  await has(node(page, '갑끝'), ['갑끝', '헷갈림'], '70% 이상');
  await zoom(page, 50);
  await has(node(page, '갑뿌리'), ['갑뿌리', '아래 2'], '숨은 자손의 헷갈림은 표시 안 함');
  await zoom(page, 30);
  await has(group(page, '갑'), ['갑', '지식 3', '헷갈림 1'], '상자');
}));

test('T102 29 그룹 없는 가지: 40% 아래 이름표, 40~70% 맨 위 원과 아래 n', O, () => withApp(async ({ page }) => {
  await seed(page, [['묶음', null, '갑'], ['풀가지', '묶음', ''], ['풀잎', '풀가지'], ['홀로']]);
  await zoom(page, 30);
  await count(page.locator('.fold.pill'), 2, '이름표');
  await has(pill(page, '풀가지'), ['풀가지', '지식 2'], '두 개 이상');
  await has(pill(page, '홀로'), ['홀로'], '하나면 지식 줄 없음');
  await has(group(page, '갑'), ['갑', '지식 1'], '그룹 상자에 그룹 없는 자손은 안 셈');
  await zoom(page, 50);
  await count(page.locator('.fold'), 0, '이름표 없음');
  await shown(page, ['묶음', '풀가지', '홀로'], '상위가 그룹 안인 가지의 맨 위도 보임');
  await has(node(page, '풀가지'), ['풀가지', '아래 1'], '아래 n');
  await has(node(page, '묶음'), ['묶음'], '다른 덩어리의 자손은 안 셈');
}));

test('T103 30 상자·이름표를 누르면 그 덩어리를 가운데에 두고 70%', O, () => withApp(async ({ page }) => {
  await seed(page, [...TWO, ['홀로']]);
  await zoom(page, 30);
  await group(page, '갑').click();
  await zoomIs(page, 70);
  const map = await mid(page.locator('#map'));
  const frame = await mid(page.locator('.grp[data-group="갑"]'));
  near(frame.x, map.x, '그룹 가운데 x'); near(frame.y, map.y, '그룹 가운데 y');
  await zoom(page, 30);
  await pill(page, '홀로').click();
  await zoomIs(page, 70);
  const at = await mid(node(page, '홀로'));
  near(at.x, map.x, '이름표 가운데 x'); near(at.y, map.y, '이름표 가운데 y');
}));

test('T104 30 상자·이름표를 끌면 안의 지식이 함께 옮겨지고 저장된다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [...TWO, ['풀'], ['풀잎', '풀']]);
  const before = await centers(page);
  await zoom(page, 30);
  await drag(page, await mid(group(page, '갑')), 60, 45);
  await drag(page, await mid(pill(page, '풀')), -30, 60);
  await zoomIs(page, 30);
  const saved = Object.fromEntries((await listMap(page)).nodes.map((n) => [n.id, n]));
  for (const [titles, dx, dy] of [[['갑뿌리', '갑중간', '갑끝'], 200, 150], [['풀', '풀잎'], -100, 200]]) {
    for (const t of titles) {
      near(saved[ids[t]].x, before[ids[t]].x + dx, `${t} x`); near(saved[ids[t]].y, before[ids[t]].y + dy, `${t} y`);
    }
  }
  assert.equal(saved[ids['을뿌리']].x ?? null, null, '다른 덩어리는 그대로');
}));

test('T105 30 접힌 대상으로 가면 70%, 보이면 배율 유지, 닫아도 되돌리지 않는다 (필수)', O, () => withApp(async ({ app, page }) => {
  await seed(page, TWO);
  await zoom(page, 50);
  await search(page, '갑뿌리');
  await until(async () => wins(app).length === 1, '지식 창', 5000);
  await zoomIs(page, 50);
  await zoom(page, 30);
  await search(page, '갑끝');
  await zoomIs(page, 70);
  await count(page.locator('.react-flow__node.hit').filter({ hasText: '갑끝' }), 1, '강조');
  const kp = wins(app)[0];
  await until(async () => (await kp.locator('#kpTitle').innerText({ timeout: 500 })) === '갑끝', '새 대상의 창', 5000); // 읽는 중에는 Esc를 못 받는다
  await kp.keyboard.press('Escape').catch(() => {}); // 누르는 순간 창이 닫혀 키 떼기는 실패한다
  await eq(async () => wins(app).length, 0, '창 닫힘');
  await zoomIs(page, 70);
  await page.click('.react-flow__pane', { position: { x: 5, y: 300 } });
  await zoom(page, 30);
  await page.click('#reviewStart'); // 점검한 적 없는 지식 4개라 바로 시작
  await zoomIs(page, 70);
  await count(page.locator('.react-flow__node.cur'), 1, '복습 대상');
  await page.locator('#review button', { hasText: '끝내기' }).click();
  await zoomIs(page, 70);
}));

test('T106 31 대상이 여럿이면 찾음 n, 대상 없는 상자·원은 흐리게', O, () => withApp(async ({ page }) => {
  await seed(page, [['갑뿌리', null, '갑'], ['사과 하나', '갑뿌리'], ['사과 둘', '갑뿌리'], ['을뿌리', null, '을']]);
  await search(page, '사과');
  await count(page.locator('.react-flow__node.hit'), 2, '검색');
  await zoom(page, 30);
  await has(group(page, '갑'), ['갑', '지식 3', '찾음 2'], '상자');
  assert.equal(await css(group(page, '갑'), 'opacity'), '1');
  assert.equal(await css(group(page, '을'), 'opacity'), '0.3');
  await zoom(page, 50);
  await has(node(page, '갑뿌리'), ['갑뿌리', '아래 2', '찾음 2'], '원');
  assert.doesNotMatch(await node(page, '갑뿌리').getAttribute('class'), /\bmiss\b/);
  assert.match(await node(page, '을뿌리').getAttribute('class'), /\bmiss\b/);
}));

test('T107 31 연결 없음은 모두 보이게 맞추고, 접히면 이름표에 찾음', O, () => withApp(async ({ page }) => {
  await seed(page, [['짝'], ['짝꿍', '짝'], ...Array.from({ length: 14 }, (_, i) => [`혼자${i + 10}`])]);
  await page.click('#lonely');
  await until(async () => Number((await page.locator('#zPct').innerText()).replace('%', '')) < 40, '40% 아래', 5000);
  await count(page.locator('.fold.pill').filter({ hasText: '찾음 1' }), 14, '이름표 찾음');
  assert.equal(await css(pill(page, '짝'), 'opacity'), '0.3');
}));

test('T108 31 떠올리는 가지의 덩어리는 접지 않고 합친 선도 없다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['갑뿌리', null, '갑'], ['갑자식', '갑뿌리'], ['을뿌리', null, '을'], ['을자식', '을뿌리']]);
  await link(page, ids, [['갑자식', '을자식']]);
  await reload(page);
  await node(page, '갑뿌리').click({ button: 'right' });
  await page.click('#practiceStart');
  await zoom(page, 30);
  await count(page.locator('.react-flow__node'), 2, '가지의 덩어리는 펼침');
  await count(group(page, '갑'), 0, '갑 상자 없음');
  await count(group(page, '을'), 1, '다른 덩어리는 접힘');
  await count(page.locator('.count'), 0, '떠올리는 중 합친 선 없음');
  await page.locator('#practice button', { hasText: '끝내기' }).click();
  await count(page.locator('.react-flow__node'), 0, '끝내면 접힘');
  await count(group(page, '갑'), 1, '갑 상자');
  await count(page.locator('.count'), 1, '합친 선');
}));

test('T109 31 ⌘A는 보이는 원만 고른다', O, () => withApp(async ({ page }) => {
  await seed(page, TWO);
  await zoom(page, 50);
  await selectAll(page);
  await eq(async () => (await page.locator('#selBar span').allInnerTexts()), ['2개 선택'], '보이는 것만');
  await page.keyboard.press('Escape');
  await zoom(page, 30);
  await selectAll(page);
  await sleep(300);
  assert.equal(await page.locator('#selBar').count(), 0);
}));

test('T110 32 연관선은 평소 흐리게, 마우스를 올리거나 창을 연 지식의 선은 진하게', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [['가'], ['나']]);
  await link(page, ids, [['가', '나']]);
  await reload(page);
  const line = page.locator('.react-flow__edge.link .react-flow__edge-path');
  const faint = () => eq(() => css(line, 'opacity'), '0.3', '흐리게');
  const strong = () => eq(() => css(line, 'opacity'), '1', '진하게');
  await faint();
  await node(page, '가').hover();
  await strong();
  await page.mouse.move(5, 400);
  await faint();
  await node(page, '나').click();
  await until(async () => wins(app).length === 1, '지식 창', 5000);
  await page.mouse.move(5, 400);
  await strong();
}));

test('T111 33 접힌 끝이 있는 연관선은 대표 사이 하나로 합쳐 개수를 보인다 (필수)', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['갑뿌리', null, '갑'], ['갑자식', '갑뿌리'], ['을뿌리', null, '을'], ['을자식', '을뿌리']]);
  await link(page, ids, [['갑자식', '을뿌리'], ['갑자식', '을자식'], ['갑뿌리', '갑자식']]);
  await reload(page);
  await count(page.locator('.react-flow__edge.link'), 3, '70% 이상');
  await count(page.locator('.count'), 0, '합친 선 없음');
  for (const pct of [50, 30]) {
    await zoom(page, pct);
    await count(page.locator('.react-flow__edge.link'), 0, `${pct}% 이름 있는 선 없음`);
    await eq(() => page.locator('.count').allInnerTexts(), ['2'], `${pct}% 개수(같은 덩어리 안은 안 그림)`);
    await count(page.locator('.merged line'), 1, `${pct}% 선 하나`);
  }
  await page.locator('.count').click({ button: 'right', force: true });
  await sleep(200);
  assert.equal(await page.locator('#nodeMenu').count(), 0);
  await count(page.locator('.merged line.strong'), 0, '평소');
  await group(page, '갑').hover();
  await count(page.locator('.merged line.strong'), 1, '대표에 올리면 굵게');
  await zoom(page, 50);
  await page.mouse.move(5, 400);
  await node(page, '을뿌리').hover();
  await count(page.locator('.merged line.strong'), 1, '원에 올려도 굵게');
}));

test('T112 34 연관선·연결점은 파랑 둥근 점선, 그룹 테두리는 주황 긴 점선', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['가', null, '갑'], ['나', '가']]);
  await link(page, ids, [['가', '나']]);
  await reload(page);
  const line = page.locator('.react-flow__edge.link .react-flow__edge-path');
  assert.equal(await css(line, 'stroke'), BLUE);
  assert.equal(await css(line, 'strokeLinecap'), 'round');
  assert.equal(await css(node(page, '가').locator('.react-flow__handle').first(), 'backgroundColor'), BLUE);
  assert.equal(await css(page.locator('.grp'), 'borderTopColor'), 'rgb(217, 119, 87)');
  assert.equal(await css(page.locator('.grp'), 'borderTopStyle'), 'dashed');
  assert.notEqual(await css(page.locator('.react-flow__edge:not(.link) .react-flow__edge-path'), 'stroke'), BLUE);
}));

// ---- T60~T62 대체: 기대 결과는 같고, 자식 지식이 보이는 70%에서 우클릭한다

/** read()가 want가 될 때까지 기다려 단언한다 */
const parents = (page, want) => eq(async () => {
  const { nodes } = await listMap(page);
  return Object.fromEntries(nodes.map((n) => [n.title, nodes.find((p) => p.id === n.parentId)?.title ?? null]));
}, want, '상위');
const edges = (page, want) => eq(async () => (await page.locator('.react-flow__edge').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).sort(), want, '가지 선');
const texts = (loc, want) => eq(async () => (await loc.allInnerTexts()).map((t) => t.trim()), want, '글');
const moved = (sb) => sql(sb.db, 'select count(*) from reparents').out;
async function reparentForm(page, title) {
  await openMap(page);
  await zoom(page, 70);
  await node(page, title).click({ button: 'right' });
  await page.locator('#nodeMenu #reparent').click();
  const form = page.locator('#reparentForm');
  await form.waitFor();
  return form;
}
async function toTop(page, title) {
  const form = await reparentForm(page, title);
  await form.getByRole('button', { name: '최상위로', exact: true }).click();
  await form.waitFor({ state: 'detached' });
}
async function under(page, title, parent) {
  const form = await reparentForm(page, title);
  await form.getByRole('button', { name: '붙일 지식' }).click();
  await form.getByRole('option', { name: parent, exact: true }).click();
  await form.getByRole('button', { name: '바꾸기', exact: true }).click();
  await form.waitFor({ state: 'detached' });
}

test('T113 상위 바꾸기: 최상위로 보내고 다른 지식 아래로 옮기면 지도 선이 바뀌고 다시 켜도 남는다 (필수)', O, async () => {
  const sb = sandbox();
  let ids;
  const top = { '부모 지식': null, '자식 지식': null, '다른 지식': null };
  const after = { ...top, '자식 지식': '다른 지식' };
  await withApp(async ({ page }) => {
    ids = await seed(page, [['부모 지식'], ['자식 지식', '부모 지식'], ['다른 지식']]);
    await edges(page, [`${ids['부모 지식']}>${ids['자식 지식']}`]);
    await node(page, '자식 지식').click({ button: 'right' });
    assert.equal((await page.locator('#nodeMenu #reparent').innerText()).trim(), '상위 바꾸기');
    await page.keyboard.press('Escape');

    await toTop(page, '자식 지식');
    await parents(page, top);
    await edges(page, []);
    assert.equal(moved(sb), '1');

    await under(page, '자식 지식', '다른 지식');
    await parents(page, after);
    await edges(page, [`${ids['다른 지식']}>${ids['자식 지식']}`]);
    assert.equal(moved(sb), '2');
    assert.equal(sql(sb.db, `select parent_id from nodes where id = '${ids['자식 지식']}'`).out, ids['부모 지식']);
    assert.equal(sql(sb.db, 'select count(*) from entries').out, '3');
  }, sb);
  await withApp(async ({ page }) => {
    await openMap(page);
    await parents(page, after);
    await edges(page, [`${ids['다른 지식']}>${ids['자식 지식']}`]);
  }, sb);
  assert.equal(calls(sb).length, 0);
});

test('T114 후보에는 자기와 자손이 없고, 취소하면 그대로이며, 후보가 없으면 바꾸기가 꺼진다 (필수)', O, () => withApp(async ({ sb, page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ids = await seed(page, [['뿌리'], ['가지', '뿌리'], ['잎', '가지'], ['형제', '뿌리'], ['남남']]);
  const form = await reparentForm(page, '가지');
  await form.getByRole('button', { name: '붙일 지식' }).click();
  assert.deepEqual((await form.getByRole('option').allInnerTexts()).map((t) => t.trim()).sort(), ['남남', '뿌리', '형제']);
  await form.getByRole('button', { name: '붙일 지식' }).click(); // 목록 닫기
  await form.getByRole('button', { name: '취소', exact: true }).click();
  await form.waitFor({ state: 'detached' });
  assert.equal(moved(sb), '0');

  await page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), ids['남남']);
  await reload(page);
  const root = await reparentForm(page, '뿌리');
  assert.equal(await root.getByRole('button', { name: '바꾸기', exact: true }).isDisabled(), true);
  assert.equal(await root.getByRole('button', { name: '최상위로', exact: true }).isVisible(), true);
  await root.getByRole('button', { name: '취소', exact: true }).click();
  await root.waitFor({ state: 'detached' });
  await parents(page, { '뿌리': null, '가지': '뿌리', '잎': '가지', '형제': '뿌리' });
  assert.equal(moved(sb), '0');
  assert.deepEqual(errors, []);
}));

test('T115 상위를 바꾸면 열린 지식 창의 하위 가지 목록이 토글을 켠 채 바로 갱신된다', O, () => withApp(async ({ app, page }) => {
  await seed(page, [['뿌리 지식'], ['자식 지식', '뿌리 지식'], ['손자 지식', '자식 지식'], ['새 상위']]);
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), node(page, '뿌리 지식').click()]);
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList li').first().waitFor();
  const subs = kp.locator('#kpList h2.sub');
  const both = ['자식 지식', '손자 지식'];
  await kp.click('#kpTree');
  await texts(subs, both);

  await under(page, '자식 지식', '새 상위');
  await texts(subs, []);
  assert.equal(await kp.locator('#kpTree').getAttribute('aria-pressed'), 'true');
  await texts(kp.locator('#kpList .q'), ['뿌리 지식 질문']);

  await under(page, '자식 지식', '뿌리 지식');
  await texts(subs, both);
  assert.equal(await kp.locator('#kpTree').getAttribute('aria-pressed'), 'true');
}));
