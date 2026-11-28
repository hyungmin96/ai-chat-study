// 개선 회차 18 작업 4·항목 21 (T73~T88). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, until, sleep } from './helpers.mjs';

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
    await fn({ sb, app, page });
  } finally {
    await app.close().catch(() => {});
  }
}

function respond(sb, answer, meta = {}) {
  const info = { situation: '실내', placement: { mode: 'new', targetId: null, title: '새 지식' }, relatedIds: [], ...meta };
  setResponses(sb, [{ raw: JSON.stringify({ type: 'result', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify(info)}` }) }]);
}
async function ask(page, question, marker) {
  await page.fill('#q', question);
  await page.click('#send');
  const turn = page.locator('#log .turn', { hasText: marker });
  await turn.locator('.cardBtn').waitFor({ timeout: 15000 });
  return turn;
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
async function groupAs(page, name) {
  await page.locator('#selBar button', { hasText: '그룹으로 묶기' }).click();
  await page.fill('#groupBox input[name=text]', name);
  await page.press('#groupBox input[name=text]', 'Enter');
}
async function connect(page, a, b) {
  const from = await mid(node(page, a).locator('.react-flow__handle[data-handleid="r"]'));
  const to = await mid(node(page, b).locator('.react-flow__handle[data-handleid="l"]'));
  await drag(page, from, to.x - from.x, to.y - from.y);
}
const link = (page, source, target) => page.evaluate(([s, t]) => window.api.link({ source: s, target: t, sourceHandle: 'r', targetHandle: 'l' }), [source, target]);
const nameLink = (page, source, target, name) => page.evaluate(([s, t, n]) => window.api.nameLink(s, t, n), [source, target, name]);

test('T73 저장 위치 바꾸기: 새 가지를 다른 지식 아래로 옮기면 상위의 그룹에 들어간다 (필수)', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['네트워크', null, '기초'], ['TCP']]);
  respond(sb, '창 답', { placement: { mode: 'branch', targetId: ids.TCP, title: '창 크기' } });
  const turn = await ask(page, '창은 뭐야?', '창 답');
  await turn.locator('.moveBtn').click();
  await text(page.locator('#pickBar'), /「창 크기」 붙일 지식을 누르세요/, '고르기 줄');
  await page.locator('#map').waitFor();
  await sleep(300);
  assert.match(await node(page, '창 크기').getAttribute('class'), /\bmiss\b/);
  await node(page, '네트워크').click();
  await page.locator('#pickMenu button', { hasText: '「네트워크」 아래 새 가지' }).click();
  await eventually(async () => (await one(page, '창 크기')).parentId === ids['네트워크'], '상위 변경');
  assert.equal((await one(page, '창 크기')).label, '기초');
  await text(turn.locator('.savedAt'), /「네트워크」 아래 새 가지/, '저장 위치 글');
  assert.equal(await page.locator('#pickBar').count(), 0);
}));

test('T74 저장 위치 바꾸기: 덧붙인 답은 그 문답 하나만 옮기고, 새 가지면 제목을 묻는다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['TCP'], ['UDP']]);
  respond(sb, '덧붙인 답', { placement: { mode: 'append', targetId: ids.TCP, title: 'TCP' } });
  const q = '수신 창은 뭐고 혼잡 창과는 어떻게 다른지 아주 자세하게 알려 줄래? 예시도 같이';
  const turn = await ask(page, q, '덧붙인 답');
  await turn.locator('.moveBtn').click();
  await page.locator('#pickBar').waitFor();
  await sleep(300);
  assert.match(await node(page, 'TCP').getAttribute('class'), /\bmiss\b/);
  await node(page, 'UDP').click();
  await page.locator('#pickMenu button', { hasText: '「UDP」에 덧붙임' }).click();
  await eventually(async () => (await entries(page, ids.UDP)).length === 2, 'UDP에 덧붙임');
  assert.deepEqual(await entries(page, ids.TCP), ['TCP 질문']);
  await text(turn.locator('.savedAt'), /「UDP」에 덧붙임/, '저장 위치 글');
  await turn.locator('.moveBtn').click();
  await node(page, 'TCP').click();
  await page.locator('#pickMenu button', { hasText: '「TCP」 아래 새 가지' }).click();
  assert.equal(await page.inputValue('#titleForm input[name=title]'), q.slice(0, 40));
  await page.fill('#titleForm input[name=title]', '수신 창');
  await page.press('#titleForm input[name=title]', 'Enter');
  await eventually(async () => (await one(page, '수신 창'))?.parentId === ids.TCP, '새 가지');
  assert.deepEqual(await entries(page, (await one(page, '수신 창')).id), [q]);
  assert.deepEqual(await entries(page, ids.UDP), ['UDP 질문']);
}));

test('T75 저장 위치 바꾸기: Esc 취소, 덧붙임으로 합치면 연결선이 이름과 함께 가고 대상의 선이 남는다', O, () => withApp(async ({ sb, page }) => {
  await page.evaluate(() => localStorage.setItem('treeMin', 'true')); // 트리를 접어 지도를 넓게
  const ids = await seed(page, [['씨'], ['디'], ['대상']]);
  respond(sb, '합칠 답', { placement: { mode: 'new', targetId: null, title: '엑스' } });
  const turn = await ask(page, '엑스 질문', '합칠 답');
  const x = (await one(page, '엑스')).id;
  await link(page, x, ids['씨']); await nameLink(page, x, ids['씨'], '옮길 이름');
  await link(page, x, ids['디']); await nameLink(page, x, ids['디'], '버릴 이름');
  await link(page, ids['디'], ids['대상']); await nameLink(page, ids['디'], ids['대상'], '남을 이름');
  await turn.locator('.moveBtn').click();
  await page.locator('#pickBar').waitFor();
  await page.keyboard.press('Escape');
  await count(page.locator('#pickBar'), 0, 'Esc 취소');
  assert.equal((await info(page, '엑스')).length, 1);
  await turn.locator('.moveBtn').click();
  await sleep(300);
  await node(page, '대상').click();
  await page.locator('#pickMenu button', { hasText: '「대상」에 덧붙임' }).click();
  await eventually(async () => (await info(page, '엑스')).length === 0, '합치기');
  assert.deepEqual(await entries(page, ids['대상']), ['대상 질문', '엑스 질문']);
  const links = (await listMap(page)).links.map((l) => `${l.source}>${l.target}:${l.name}`).sort();
  assert.deepEqual(links, [`${ids['대상']}>${ids['씨']}:옮길 이름`, `${ids['디']}>${ids['대상']}:남을 이름`].sort());
}));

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

test('T77 떠올리는 중에는 선택 줄·복사·연결 없음·바꾸기가 막힌다', O, () => withApp(async ({ sb, page }) => {
  await seed(page, [['뿌리'], ['잎', '뿌리'], ['남남']]);
  respond(sb, '연습 전 답', { placement: { mode: 'new', targetId: null, title: '새것' } });
  const turn = await ask(page, '연습 전 질문', '연습 전 답');
  await openMap(page, false);
  await node(page, '뿌리').click({ button: 'right' });
  await page.click('#practiceStart');
  assert.ok(await turn.locator('.moveBtn').isDisabled());
  assert.ok(await page.locator('#lonely').isDisabled());
  await selectAll(page);
  await sleep(300);
  assert.equal(await page.locator('#selBar').count(), 0);
  await boxPick(page, '남남');
  await sleep(300);
  assert.equal(await page.locator('#selBar').count(), 0);
  await node(page, '남남').click({ button: 'right' });
  assert.ok(await page.locator('#copyTo').isDisabled());
}));

test('T78 묶기: 하위가 있으면 자식까지를 묻고, 되돌리면 자리와 소속이 돌아온다 (필수)', O, () => withApp(async ({ page }) => {
  await seed(page, [['부모'], ['자식', '부모'], ['남남']]);
  await openMap(page);
  const before = await centers(page);
  await boxPick(page, '부모');
  await groupAs(page, '망');
  await page.locator('#askDlg').waitFor();
  assert.match(await page.locator('#askDlg').innerText(), /이 지식만 \(1개\)/);
  await page.locator('#askDlg button', { hasText: '자식까지 (2개)' }).click();
  await eventually(async () => (await one(page, '자식')).label === '망', '자식까지');
  assert.equal((await one(page, '부모')).label, '망');
  assert.equal((await one(page, '남남')).label, null);
  await page.locator('.grp[data-group="망"]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.react-flow__node .cat').count(), 0);
  await page.click('#groupUndo');
  await eventually(async () => (await one(page, '부모')).label === null, '되돌리기');
  assert.equal((await one(page, '자식')).label, null);
  await sleep(300);
  const after = await centers(page);
  for (const id of Object.keys(before)) { near(after[id].x, before[id].x, 'x'); near(after[id].y, before[id].y, 'y'); }
  assert.equal(await page.locator('#groupUndo').count(), 0);
}));

test('T79 그룹: 모으기, 테두리 끌기는 구성원만 함께, 새 하위는 같은 그룹, 빈 이름은 빼기', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['하나'], ['둘'], ['셋']]);
  await openMap(page);
  await selectAll(page);
  await groupAs(page, '묶음');
  await eventually(async () => (await listMap(page)).nodes.every((n) => n.label === '묶음'), '묶기');
  await sleep(500);
  const at = await centers(page), all = Object.values(at);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 104, '겹치지 않음')));
  const zoom = await page.locator('.react-flow__viewport').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
  const edge = await page.locator('.grp[data-group="묶음"] i.b').boundingBox();
  await drag(page, { x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 }, 60, 40);
  const moved = await centers(page);
  for (const id of Object.values(ids)) { near(moved[id].x - at[id].x, 60 / zoom, 'dx'); near(moved[id].y - at[id].y, 40 / zoom, 'dy'); }
  assert.ok((await listMap(page)).nodes.every((n) => n.x != null && n.y != null));
  const child = await page.evaluate((id) => window.api.save({ mode: 'branch', targetId: id, title: '넷', question: '넷?', answer: '넷.', situation: '실내' }), ids['하나']);
  assert.equal((await listMap(page)).nodes.find((n) => n.id === child).label, '묶음');
  await reload(page);
  await openMap(page);
  await boxPick(page, '둘');
  const kept = (await centers(page))[ids['둘']];
  await groupAs(page, '');
  await eventually(async () => (await one(page, '둘')).label === null, '빼기');
  await sleep(300);
  near((await centers(page))[ids['둘']].x, kept.x, '자리 유지');
}));

test('T80 그룹: 다른 그룹의 하위는 넣지도 움직이지도 않고, 상위를 끌어도 남는다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['상위'], ['하위', '상위', '둘째']]);
  await openMap(page);
  const at = await centers(page);
  await boxPick(page, '상위');
  await groupAs(page, '첫째');
  await eventually(async () => (await one(page, '상위')).label === '첫째', '묶기');
  assert.equal(await page.locator('#askDlg').count(), 0);
  assert.equal((await one(page, '하위')).label, '둘째');
  await page.keyboard.press('Escape');
  await sleep(500);
  await drag(page, await mid(node(page, '상위')), -90, -60);
  const after = await centers(page);
  assert.ok(after[ids['상위']].x < at[ids['상위']].x - 30, '상위는 이동');
  near(after[ids['하위']].x, at[ids['하위']].x, '하위 x');
  near(after[ids['하위']].y, at[ids['하위']].y, '하위 y');
}));

test('T81 관계 이름: 선을 긋자마자 입력, 선 위에 보이고 우클릭으로 바꾸며 다시 켜도 남는다 (필수)', O, async () => {
  const sb = sandbox();
  await withApp(async ({ page }) => {
    await seed(page, [['왼쪽'], ['오른쪽']]);
    await openMap(page);
    await connect(page, '왼쪽', '오른쪽');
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

test('T82 관계 이름: Esc면 이름 없이 선 유지, 이미 이어진 둘은 새 선·입력창 없음, 30자 제한', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['왼쪽'], ['오른쪽']]);
  await openMap(page);
  await connect(page, '왼쪽', '오른쪽');
  await page.locator('#linkName').waitFor();
  await page.keyboard.press('Escape');
  await count(page.locator('#linkName'), 0, '닫힘');
  assert.deepEqual((await listMap(page)).links.map((l) => l.name || ''), ['']);
  await connect(page, '오른쪽', '왼쪽');
  await text(page.locator('#toast'), /이미 이어진 지식이에요/, '거절 이유');
  assert.equal(await page.locator('#linkName').count(), 0);
  assert.equal((await listMap(page)).links.length, 1);
  await nameLink(page, ids['왼쪽'], ids['오른쪽'], '가'.repeat(40));
  assert.equal((await listMap(page)).links[0].name, '가'.repeat(30));
}));

test('T83 연결 없음: 상위·하위·연결선이 없는 지식만 강조하고 Esc로 푼다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['상위'], ['하위', '상위'], ['이은'], ['혼자'], ['묶인 혼자', null, '그룹']]);
  await link(page, ids['이은'], ids['상위']);
  await reload(page);
  await openMap(page);
  await eventually(async () => (await page.getAttribute('#lonely', 'aria-label')) === '연결 없음 2', '개수');
  await page.click('#lonely');
  assert.equal(await page.getAttribute('#lonely', 'aria-pressed'), 'true');
  await sleep(300);
  assert.equal(await page.locator('.react-flow__node.hit').count(), 2);
  assert.equal(await page.locator('.react-flow__node.miss').count(), 3);
  assert.match(await node(page, '혼자').getAttribute('class'), /\bhit\b/);
  await page.keyboard.press('Escape');
  await count(page.locator('.react-flow__node.miss'), 0, '해제');
  assert.equal(await page.getAttribute('#lonely', 'aria-pressed'), 'false');
}));

test('T84 연결 없음 0개면 버튼 비활성', O, () => withApp(async ({ page }) => {
  await seed(page, [['상위'], ['하위', '상위']]);
  await openMap(page);
  await eventually(async () => (await page.getAttribute('#lonely', 'aria-label')) === '연결 없음 0', '개수');
  assert.ok(await page.locator('#lonely').isDisabled());
}));

async function openCopy(page, title, group) {
  await node(page, title).click({ button: 'right' });
  await page.click('#copyTo');
  await page.locator('#copyForm [aria-label="대상 그룹"]').click();
  await page.locator('#copyForm [role=option]', { hasText: group }).click();
}

test('T85 다른 그룹에 복사: 제목·문답·모양만 따로 된 사본 (필수)', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['원본', null, '갑'], ['딸림', '원본', '갑'], ['저쪽', null, '을']]);
  await page.evaluate(async (id) => { await window.api.gradeNode(id, 'unsure'); }, ids['원본']);
  await link(page, ids['원본'], ids['저쪽']);
  await reload(page);
  await openMap(page);
  await openCopy(page, '원본', '을');
  await page.locator('#copyForm button', { hasText: '복사' }).click();
  await page.locator('#askDlg button', { hasText: '자식까지 (2개)' }).click();
  await eventually(async () => (await listMap(page)).nodes.length === 5, '복사');
  const map = await listMap(page);
  const copy = map.nodes.find((n) => n.title === '원본' && n.id !== ids['원본']);
  const kid = map.nodes.find((n) => n.title === '딸림' && n.id !== ids['딸림']);
  assert.deepEqual([copy.parentId, copy.label, copy.weak], [null, '을', false]);
  assert.deepEqual([kid.parentId, kid.label], [copy.id, '을']);
  assert.deepEqual(await entries(page, copy.id), ['원본 질문']);
  assert.equal(map.links.length, 1);
  await sleep(500);
  const at = await centers(page);
  assert.ok(at[copy.id].x > at[ids['저쪽']].x + 104 && at[kid.id].x > at[ids['저쪽']].x, '대상 그룹 오른쪽');
}));

test('T86 복사: 자기 그룹은 대상에 없고, 새 이름이 비면 거절, 이 지식만, 이후는 따로', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [['원본', null, '갑'], ['딸림', '원본', '갑'], ['저쪽', null, '을']]);
  await openMap(page);
  await node(page, '원본').click({ button: 'right' });
  await page.click('#copyTo');
  await page.locator('#copyForm [aria-label="대상 그룹"]').click();
  assert.deepEqual((await page.locator('#copyForm [role=option]').allInnerTexts()).map((t) => t.trim()), ['을', '새 그룹']);
  await page.locator('#copyForm [role=option]', { hasText: '새 그룹' }).click();
  await page.locator('#copyForm button', { hasText: '복사' }).click();
  await text(page.locator('#toast'), /그룹 이름을 적어 주세요/, '거절');
  await page.fill('#copyForm input[name=group]', '병');
  await page.locator('#copyForm button', { hasText: '복사' }).click();
  await page.locator('#askDlg button', { hasText: '이 지식만 (1개)' }).click();
  await eventually(async () => (await listMap(page)).nodes.length === 4, '복사');
  const copy = (await info(page, '원본')).find((n) => n.id !== ids['원본']);
  assert.equal(copy.label, '병');
  await page.evaluate((id) => window.api.save({ mode: 'append', targetId: id, title: '원본', question: '나중 질문', answer: '나중 답', situation: '실내' }), ids['원본']);
  assert.deepEqual(await entries(page, copy.id), ['원본 질문']);
}));

test('T87 원형 지식: 지름 104, 제목 3줄, 간격, 채점 버튼은 원 아래', O, () => withApp(async ({ page }) => {
  const long = '왜 느린 시작은 혼잡 창을 지수적으로 늘리는지에 대한 아주 긴 지식 제목 하나';
  await page.evaluate(() => localStorage.setItem('treeMin', 'true')); // 트리를 접어 지도를 넓게
  const ids = await seed(page, [['첫째'], [long, '첫째'], ['둘째']]);
  await openMap(page);
  const shape = await node(page, '첫째').locator('.node').evaluate((el) => [el.offsetWidth, el.offsetHeight, getComputedStyle(el).borderRadius]);
  assert.deepEqual(shape, [104, 104, '50%']);
  const lines = await node(page, long).locator('b').evaluate((el) => [el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight), el.scrollHeight > el.clientHeight]);
  assert.ok(lines[0] <= 3.1 && lines[1], `3줄 뒤 생략: ${lines}`);
  const at = await centers(page), a = at[ids['첫째']], c = at[ids[long]], b = at[ids['둘째']];
  near(Math.hypot(c.x - a.x, c.y - a.y), 182, '반지름');
  near(b.x - Math.max(a.x, c.x), 224, '덩어리 간격');
  await node(page, '첫째').click({ button: 'right' });
  await page.click('#practiceStart');
  const hid = page.locator('.react-flow__node .node.hid');
  await hid.click();
  const circle = await page.locator('.react-flow__node .node.open .t').boundingBox();
  const know = await page.locator('.react-flow__node .node.open .know').boundingBox();
  assert.ok(know.y >= circle.y + circle.height - 1, '원 아래');
  near(circle.width, circle.height, '펼친 노드도 원');
}));

test('T88 미니맵의 지식 점은 지식 자리의 반지름 52 원 (필수)', O, () => withApp(async ({ page }) => {
  await seed(page, [['첫째'], ['가지', '첫째'], ['둘째']]);
  await openMap(page);
  await count(page.locator('.mini circle.dot'), 3, '원 점');
  assert.equal(await page.locator('.mini rect.dot').count(), 0);
  const dots = await page.locator('.mini circle.dot').evaluateAll((els) => els.map((e) => [+e.getAttribute('cx'), +e.getAttribute('cy'), +e.getAttribute('r')].join()));
  assert.deepEqual(dots.sort(), Object.values(await centers(page)).map((p) => [p.x, p.y, 52].join()).sort());
}));
