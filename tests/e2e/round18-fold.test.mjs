// 개선 회차 18 작업 6·항목 28~34 점 표기·연관선 (T100~T112), T60~T62의 대체(T113~T115). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep, useSonnet } from './helpers.mjs';

const O = { timeout: 90000 };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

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
    await useSonnet(page);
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
/** 보이는 지식의 제목(정렬) */
const shown = (page, want, msg) => eq(async () => (await page.locator('.react-flow__node b').allInnerTexts()).sort(), [...want].sort(), msg);
/** 지식 제목의 투명도 {제목: opacity} */
const labels = (page, want, msg) => eq(async () => Object.fromEntries(await Promise.all(Object.keys(want).map(async (t) => [t, await css(node(page, t).locator('.lbl'), 'opacity')]))), want, msg);
/** 점의 글 줄 */
const lines = async (loc) => (await loc.innerText()).split('\n').map((t) => t.trim()).filter(Boolean);
const has = (loc, want, msg) => eq(() => lines(loc), want, msg);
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
const link = (page, ids, pairs, kind) => page.evaluate(async ([list, kind]) => {
  for (const [source, target] of list) await window.api.link({ source, target, sourceHandle: 'r', targetHandle: 'l', kind });
}, [pairs.map(([a, b]) => [ids[a], ids[b]]), kind]);
const wins = (app) => app.windows().filter((w) => w.url().includes('node='));

const TWO = [['갑뿌리', null, '갑'], ['갑중간', '갑뿌리'], ['갑끝', '갑중간'], ['을뿌리', null, '을']];


test('T101 28 헷갈림: 어느 배율에서도 그 점에만 표시한다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, TWO);
  await page.evaluate((id) => window.api.gradeNode(id, 'unsure'), ids['갑끝']);
  await reload(page);
  await has(node(page, '갑끝'), ['갑끝', '헷갈림'], '100%');
  for (const pct of [100, 30]) {
    await zoom(page, pct);
    await count(page.locator('.react-flow__node.weak'), 1, `${pct}% 표시한 점`);
    assert.match(await node(page, '갑끝').getAttribute('class'), /\bweak\b/);
    assert.equal(await css(node(page, '갑끝').locator('.node'), 'outlineStyle'), 'dotted');
    assert.equal(await css(node(page, '갑끝').locator('.node'), 'outlineColor'), 'rgb(255, 107, 107)');
  }
}));

test('T105 30 대상으로 가도 배율을 바꾸지 않는다 (필수)', O, () => withApp(async ({ app, page }) => {
  await seed(page, TWO);
  await zoom(page, 50);
  await search(page, '갑뿌리');
  await until(async () => wins(app).length === 1, '지식 창', 5000);
  await zoomIs(page, 50);
  await zoom(page, 30);
  await search(page, '갑끝');
  await zoomIs(page, 30);
  await count(page.locator('.react-flow__node.hit').filter({ hasText: '갑끝' }), 1, '강조');
  assert.equal(await page.locator('#zPct').innerText(), '30%');
  const kp = wins(app)[0];
  await until(async () => (await kp.locator('#kpTitle').innerText({ timeout: 500 })) === '갑끝', '새 대상의 창', 5000); // 읽는 중에는 Esc를 못 받는다
  await kp.keyboard.press('Escape').catch(() => {}); // 누르는 순간 창이 닫혀 키 떼기는 실패한다
  await eq(async () => wins(app).length, 0, '창 닫힘');
  await zoomIs(page, 30);
}));

test('T106 31 검색 대상이 여럿이면 대상 점을 강조하고 나머지는 흐리게', O, () => withApp(async ({ page }) => {
  await seed(page, [['갑뿌리', null, '갑'], ['사과 하나', '갑뿌리'], ['사과 둘', '갑뿌리'], ['을뿌리', null, '을']]);
  await search(page, '사과');
  await count(page.locator('.react-flow__node.hit'), 2, '검색');
  await zoom(page, 30);
  await count(page.locator('.react-flow__node.miss'), 2, '대상 아님');
  await eq(() => css(node(page, '을뿌리'), 'opacity'), '0.3', '흐리게');
  assert.equal(await css(node(page, '사과 하나'), 'opacity'), '1');
  await labels(page, { '사과 하나': '1', '사과 둘': '1' }, '대상 제목');
}));

test('T109 31 ⌘A는 주변만 보기로 숨은 점을 빼고 고른다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, TWO);
  await link(page, ids, [['갑뿌리', '갑중간']]);
  await reload(page);
  const bar = (want, msg) => eq(() => page.locator('#selBar span').allInnerTexts(), [want], msg);
  await zoom(page, 30);
  await selectAll(page);
  await bar('4개 선택', '30%도 모두');
  await page.keyboard.press('Escape');
  await zoom(page, 100);
  await node(page, '갑뿌리').click({ button: 'right' });
  await page.click('#localView');
  await shown(page, ['갑뿌리', '갑중간'], '주변만 보기');
  await selectAll(page);
  await bar('2개 선택', '보이는 것만');
  assert.deepEqual(await page.locator('#selBar span').allInnerTexts(), ['2개 선택']);
}));

test('T110 32 연관선은 평소 흐리게, 마우스를 올려도 그대로이고 고르거나 패널을 연 지식의 선은 진하게', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['가'], ['나']]);
  await link(page, ids, [['가', '나']], 'rel');
  await reload(page);
  const line = page.locator('.react-flow__edge.link .react-flow__edge-path');
  const faint = () => eq(() => css(line, 'opacity'), '0.4', '흐리게');
  const strong = () => eq(() => css(line, 'opacity'), '1', '진하게');
  await faint();
  await node(page, '가').hover();
  await faint();
  await node(page, '가').click();
  await strong();
  await page.click('.react-flow__pane', { position: { x: 5, y: 300 } });
  await faint();
  await node(page, '나').dblclick();
  await count(page.locator('.fwin'), 1, '작은 창');
  await page.mouse.move(5, 400);
  await strong();
  assert.equal(await css(line, 'opacity'), '1');
}));


test('T112 34 연관선은 회색 둥근 실선, 연결점은 파랑, 같은 그룹의 점은 같은 그룹 색', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['가', null, '갑'], ['나', '가'], ['다']]);
  await link(page, ids, [['가', '다']], 'rel');
  await reload(page);
  const line = page.locator('.react-flow__edge.link .react-flow__edge-path');
  assert.equal(await css(line, 'stroke'), 'rgb(117, 117, 117)');
  assert.equal(await css(line, 'strokeLinecap'), 'round');
  assert.equal(await css(line, 'strokeDasharray'), 'none');
  assert.equal(await css(node(page, '가').locator('.react-flow__handle[data-handleid="r"]'), 'backgroundColor'), 'rgb(77, 163, 255)');
  const colour = await css(node(page, '가').locator('.node'), 'backgroundColor');
  assert.equal(await css(node(page, '나').locator('.node'), 'backgroundColor'), colour);
  assert.equal(await css(node(page, '다').locator('.node'), 'backgroundColor'), 'rgb(195, 227, 206)');
  assert.notEqual(colour, 'rgb(220, 220, 220)');
}));

test('T202 연관선 굵기·색: 연관선은 100%에서 0.35px, 50%에서 0.7px, 색은 두 배율 모두 회색. 대립선은 1.2px·2.4px (필수)', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['가'], ['나'], ['다']]);
  await link(page, ids, [['가', '나']], 'rel');
  await link(page, ids, [['가', '다']], 'vs');
  await reload(page);
  const rel = page.locator('.react-flow__edge.link.k-rel .react-flow__edge-path');
  const vs = page.locator('.react-flow__edge.link.k-vs .react-flow__edge-path');
  await zoom(page, 100);
  await zoomIs(page, 100);
  assert.equal(await css(rel, 'strokeWidth'), '0.35px', '연관 굵기 100%');
  assert.equal(await css(rel, 'stroke'), 'rgb(117, 117, 117)', '연관 색 100%');
  assert.equal(await css(vs, 'strokeWidth'), '1.2px', '대립 굵기 100%');
  await zoom(page, 50);
  await zoomIs(page, 50);
  assert.equal(await css(rel, 'strokeWidth'), '0.7px', '연관 굵기 50%');
  assert.equal(await css(rel, 'stroke'), 'rgb(117, 117, 117)', '연관 색 50%');
  assert.equal(await css(vs, 'strokeWidth'), '2.4px', '대립 굵기 50%');
}));

// ---- T60~T62 대체: 기대 결과는 같고, 자식 지식이 보이는 70%에서 우클릭한다

/** read()가 want가 될 때까지 기다려 단언한다 */
const parents = (page, want) => eq(async () => {
  const { nodes } = await listMap(page);
  return Object.fromEntries(nodes.map((n) => [n.title, nodes.find((p) => p.id === n.parentId)?.title ?? null]));
}, want, '상위');
const texts = (loc, want) => eq(async () => (await loc.allInnerTexts()).map((t) => t.trim()), want, '글');
const moved = (sb) => sql(sb.db, 'select count(*) from reparents').out;
async function reparentForm(page, title) {
  await openMap(page);
  await node(page, title).click({ button: 'right' });
  await page.locator('#nodeMenu #reparent').click();
  const form = page.locator('#reparentForm');
  await form.waitFor();
  return form;
}
async function toTop(page, title) {
  const form = await reparentForm(page, title);
  await form.getByRole('button', { name: '연관 없이 두기', exact: true }).click();
  await form.waitFor({ state: 'detached' });
}
async function under(page, title, parent) {
  const form = await reparentForm(page, title);
  await form.getByRole('button', { name: '붙일 지식' }).click();
  await form.getByRole('option', { name: parent, exact: true }).click();
  await form.getByRole('button', { name: '바꾸기', exact: true }).click();
  await form.waitFor({ state: 'detached' });
}

test('T113 연관 바꾸기: 연관 없이 두고 다른 지식의 연관으로 옮기면 상위가 바뀌고 다시 켜도 남는다 (필수)', O, async () => {
  const sb = sandbox();
  let ids;
  const top = { '부모 지식': null, '자식 지식': null, '다른 지식': null };
  const after = { ...top, '자식 지식': '다른 지식' };
  await withApp(async ({ page }) => {
    ids = await seed(page, [['부모 지식'], ['자식 지식', '부모 지식'], ['다른 지식']]);
    await node(page, '자식 지식').click({ button: 'right' });
    assert.equal((await page.locator('#nodeMenu #reparent').innerText()).trim(), '연관 바꾸기');
    await page.keyboard.press('Escape');

    await toTop(page, '자식 지식');
    await parents(page, top);
    assert.equal(moved(sb), '1');

    await under(page, '자식 지식', '다른 지식');
    await parents(page, after);
    assert.equal(moved(sb), '2');
    assert.equal(sql(sb.db, `select parent_id from nodes where id = '${ids['자식 지식']}'`).out, ids['부모 지식']);
    assert.equal(sql(sb.db, 'select count(*) from entries').out, '3');
  }, sb);
  await withApp(async ({ page }) => {
    await openMap(page);
    await parents(page, after);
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
  assert.equal(await root.getByRole('button', { name: '연관 없이 두기', exact: true }).isVisible(), true);
  await root.getByRole('button', { name: '취소', exact: true }).click();
  await root.waitFor({ state: 'detached' });
  await parents(page, { '뿌리': null, '가지': '뿌리', '잎': '가지', '형제': '뿌리' });
  assert.equal(moved(sb), '0');
  assert.deepEqual(errors, []);
}));

test('T115 연관을 바꾸면 검색으로 연 지식 창의 하위 제목 줄이 바로 갱신된다', O, () => withApp(async ({ app, page }) => {
  await seed(page, [['뿌리 지식'], ['자식 지식', '뿌리 지식'], ['손자 지식', '자식 지식'], ['새 상위']]);
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), search(page, '뿌리 지식')]);
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList li').first().waitFor();
  const subs = kp.locator('#kpList h2.sub span');
  const both = ['자식 지식', '손자 지식'];
  await texts(subs, both);

  await under(page, '자식 지식', '새 상위');
  await texts(subs, []);
  await texts(kp.locator('#kpList .q'), ['뿌리 지식 질문']);

  await under(page, '자식 지식', '뿌리 지식');
  await texts(subs, both);
  assert.deepEqual((await subs.allInnerTexts()).map((t) => t.trim()), both);
}));
