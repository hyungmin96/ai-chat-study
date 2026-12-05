// 개선 회차 18 작업 4·항목 21 (T73~T88). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, until, sleep, useSonnet } from './helpers.mjs';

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

async function reload(page) {
  await page.reload();
  await page.locator('#q').waitFor();
}
/** [[제목, 상위 제목?, 그룹?], ...] 순서대로 심고 {제목: id} */
async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, parent, group] of items) {
      out[title] = await window.api.save({ mode: parent ? 'branch' : 'new', targetId: out[parent] || null, title, question: `${title} 질문`, answer: `${title} 답`, situation: '실내' });
      if (group !== undefined) await window.api.label([out[title]], group);
    }
    return out;
  }, list);
  await reload(page);
  return ids;
}
const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
const listMap = (page) => page.evaluate(() => window.api.listMap());
const info = async (page, title) => (await listMap(page)).nodes.filter((n) => n.title === title);
const one = async (page, title) => (await info(page, title))[0];
const entries = (page, id) => page.evaluate((i) => window.api.getTimeline(i).then((l) => l.filter((e) => !e.link).map((e) => e.question)), id);
/** 지도 좌표의 지식 중심 {id: {x, y}} */
const centers = (page) => page.locator('.react-flow__node').evaluateAll((els) => Object.fromEntries(els.map((el) => {
  const m = new DOMMatrixReadOnly(el.style.transform);
  return [el.dataset.id, { x: m.e + el.offsetWidth / 2, y: m.f + el.offsetHeight / 2 }];
})));
const near = (a, b, msg, d = 2) => assert.ok(Math.abs(a - b) <= d, `${msg}: ${a} ≠ ${b}`);
const count = (loc, n, msg) => until(async () => (await loc.count()) === n, msg, 4000);
const text = (loc, re, msg) => until(async () => re.test(await loc.innerText()), msg, 4000);
const eventually = (fn, msg) => until(fn, msg, 4000);

async function openMap(page, wide = true) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
  if (wide && (await page.getAttribute('#chatFold', 'aria-expanded')) === 'true') await page.click('#chatFold');
  await sleep(300);
}
/** 바탕에서 오른쪽 끌기로 그 지식 하나만 고른다 */
async function boxPick(page, title) {
  const b = await node(page, title).boundingBox();
  await page.mouse.move(b.x - 14, b.y - 14);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(b.x + 30, b.y + 30, { steps: 5 });
  await page.mouse.up({ button: 'right' });
}
async function drag(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
  await sleep(300);
}
const mid = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
async function selectAll(page) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(`${MOD}+KeyA`);
}
async function connect(page, a, b) {
  const from = await mid(node(page, a).locator('.react-flow__handle[data-handleid="r"]'));
  const to = await mid(node(page, b).locator('.node'));
  await drag(page, from, to.x - from.x, to.y - from.y);
}
const link = (page, source, target) => page.evaluate(([s, t]) => window.api.link({ source: s, target: t, sourceHandle: 'r', targetHandle: 'l' }), [source, target]);
const nameLink = (page, source, target, name) => page.evaluate(([s, t, n]) => window.api.nameLink(s, t, n), [source, target, name]);

test('T76 선택 삭제: ⌘A는 입력 중엔 글자 선택, 확인창에 체크박스가 없고 남는 하위는 위로', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['뿌리'], ['가운데', '뿌리'], ['잎', '가운데']]);
  await openMap(page, false);
  await page.fill('#q', '쓰는 중');
  await page.focus('#q');
  await page.keyboard.press(`${MOD}+KeyA`);
  assert.equal(await page.locator('#selBar').count(), 0);
  await selectAll(page);
  await text(page.locator('#selBar'), /3개 선택/, '전체 선택');
  await page.keyboard.press('Escape');
  await count(page.locator('#selBar'), 0, 'Esc 해제');
  await boxPick(page, '가운데');
  await text(page.locator('#selBar'), /1개 선택/, '영역 선택');
  assert.equal(await page.locator('#groupBox').count(), 0);
  await page.locator('#selBar button', { hasText: '삭제' }).click();
  await page.locator('#dropDlg').waitFor();
  assert.equal(await page.locator('#dropDlg input').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '취소');
  await page.keyboard.press('Escape');
  await count(page.locator('#dropDlg'), 0, 'Esc 취소');
  assert.equal((await listMap(page)).nodes.length, 3);
  await page.locator('#selBar button', { hasText: '삭제' }).click();
  await page.locator('#dropDlg button', { hasText: '삭제' }).click();
  await eventually(async () => (await listMap(page)).nodes.length === 2, '삭제');
  assert.equal((await one(page, '잎')).parentId, ids['뿌리']);
}));

test('T77 떠올리는 중에는 선택 줄과 붙여넣기가 막힌다', O, () => withApp(async ({ page }) => {
  await seed(page, [['뿌리'], ['잎', '뿌리'], ['남남']]);
  await openMap(page, false);
  await node(page, '남남').click();
  await page.keyboard.press(`${MOD}+KeyC`);
  await node(page, '뿌리').click({ button: 'right' });
  await page.click('#practiceStart');
  await selectAll(page);
  await sleep(300);
  assert.equal(await page.locator('#selBar').count(), 0);
  await boxPick(page, '남남');
  await sleep(300);
  assert.equal(await page.locator('#selBar').count(), 0);
  await page.keyboard.press(`${MOD}+KeyV`);
  await sleep(500);
  assert.equal((await listMap(page)).nodes.length, 3, '붙여넣기가 막혀야 한다');
}));

test('T81 관계 이름: 선을 긋고 종류를 고르면 바로 입력, 선 위에 보이고 우클릭으로 바꾸며 다시 켜도 남는다 (필수)', O, async () => {
  const sb = sandbox();
  await withApp(async ({ page }) => {
    await seed(page, [['왼쪽'], ['오른쪽']]);
    await openMap(page);
    await connect(page, '왼쪽', '오른쪽');
    await page.click('#linkType [data-kind="rel"]');
    await page.fill('#linkName input', '같은 원리');
    await page.press('#linkName input', 'Enter');
    await page.locator('.react-flow__edge-text', { hasText: '같은 원리' }).waitFor();
    await page.locator('.react-flow__edge-textwrapper').click({ button: 'right' });
    await page.locator('#nodeMenu button', { hasText: '이름 바꾸기' }).click();
    assert.equal(await page.inputValue('#linkName input'), '같은 원리');
    await page.fill('#linkName input', '반대 개념');
    await page.press('#linkName input', 'Enter');
    await page.locator('.react-flow__edge-text', { hasText: '반대 개념' }).waitFor();
  }, sb);
  await withApp(async ({ page }) => {
    await openMap(page);
    await page.locator('.react-flow__edge-text', { hasText: '반대 개념' }).waitFor();
    assert.equal((await listMap(page)).links[0].name, '반대 개념');
  }, sb);
});

test('T82 관계 이름: Esc면 이름 없이 선 유지, 30자 제한', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['왼쪽'], ['오른쪽']]);
  await openMap(page);
  await connect(page, '왼쪽', '오른쪽');
  await page.click('#linkType [data-kind="rel"]');
  await page.locator('#linkName').waitFor();
  await page.keyboard.press('Escape');
  await count(page.locator('#linkName'), 0, '닫힘');
  assert.deepEqual((await listMap(page)).links.map((l) => l.name || ''), ['']);
  await nameLink(page, ids['왼쪽'], ids['오른쪽'], '가'.repeat(40));
  assert.equal((await listMap(page)).links[0].name, '가'.repeat(30));
}));

test('T86 복사·붙여넣기: 고른 지식만 제목·문답의 사본(상위·그룹 없음), 이후는 따로', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['원본', null, '갑'], ['딸림', '원본', '갑']]);
  await openMap(page);
  await node(page, '원본').click();
  await page.keyboard.press(`${MOD}+KeyC`);
  await page.keyboard.press(`${MOD}+KeyV`);
  await text(page.locator('#toast'), /1개를 붙여넣었어요/, '붙여넣기');
  await eventually(async () => (await listMap(page)).nodes.length === 3, '복사');
  const copy = (await info(page, '원본')).find((n) => n.id !== ids['원본']);
  assert.deepEqual([copy.parentId, copy.label ?? null], [null, null]);
  assert.deepEqual(await entries(page, copy.id), ['원본 질문']);
  await page.evaluate((id) => window.api.save({ mode: 'append', targetId: id, title: '원본', question: '나중 질문', answer: '나중 답', situation: '실내' }), ids['원본']);
  assert.deepEqual(await entries(page, copy.id), ['원본 질문']);
}));

test('T87 점 지식: 보이는 선이 없으면 모두 같은 크기의 원, 제목 2줄, 간격, 채점 버튼은 점 아래', O, () => withApp(async ({ page }) => {
  const long = '왜 느린 시작은 혼잡 창을 지수적으로 늘리는지에 대한 아주 긴 지식 제목 하나';
  await page.evaluate(() => localStorage.setItem('treeMin', 'true')); // 트리를 접어 지도를 넓게
  const ids = await seed(page, [['첫째'], [long, '첫째'], ['둘째']]);
  await openMap(page);
  const shape = (title) => node(page, title).locator('.node').evaluate((el) => [el.offsetWidth, el.offsetHeight, getComputedStyle(el).borderRadius]);
  const first = await shape('첫째');
  assert.equal(first[2], '50%');
  assert.deepEqual(await shape('둘째'), first);
  const lines = await node(page, long).locator('b').evaluate((el) => [el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight), el.scrollHeight > el.clientHeight]);
  assert.ok(lines[0] <= 2.1 && lines[1], `2줄 뒤 생략: ${lines}`);
  const at = await centers(page), a = at[ids['첫째']], c = at[ids[long]], b = at[ids['둘째']];
  near(Math.hypot(c.x - a.x, c.y - a.y), 182, '반지름');
  near(b.x - Math.max(a.x, c.x), 224, '덩어리 간격');
  await node(page, '첫째').click({ button: 'right' });
  await page.click('#practiceStart');
  const hid = page.locator('.react-flow__node .node.hid');
  await hid.click();
  const circle = await page.locator('.react-flow__node .node.open .t').boundingBox();
  const know = await page.locator('.react-flow__node .node.open .know').boundingBox();
  assert.ok(know.y >= circle.y + circle.height - 1, '점 아래');
  near(circle.width, circle.height, '펼친 노드도 점');
}));

test('T88 미니맵의 지식 점은 지식 자리의 반지름 52 원 (필수)', O, () => withApp(async ({ page }) => {
  await seed(page, [['첫째'], ['가지', '첫째'], ['둘째']]);
  await openMap(page);
  await count(page.locator('.mini circle.dot'), 3, '원 점');
  assert.equal(await page.locator('.mini rect.dot').count(), 0);
  const dots = await page.locator('.mini circle.dot').evaluateAll((els) => els.map((e) => [+e.getAttribute('cx'), +e.getAttribute('cy'), +e.getAttribute('r')].join()));
  assert.deepEqual(dots.sort(), Object.values(await centers(page)).map((p) => [p.x, p.y, 52].join()).sort());
}));
