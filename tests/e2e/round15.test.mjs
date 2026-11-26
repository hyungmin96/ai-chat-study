// 개선 회차 15 (T60~T72). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다(helpers.mjs의 launch는 낡아서 쓰지 않는다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep } from './helpers.mjs';

const O = { timeout: 60000 };

/** sb를 다시 넘기면 같은 DB·userData로 앱을 다시 켠다 */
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

/** 지금 앱이 받는 CLI 출력: 답 본문 + <<<META>>> + JSON. 다음 호출의 응답을 이것 하나로 바꾼다 */
function respond(sb, answer, meta = {}) {
  const info = { situation: '실내', placement: { mode: 'new', targetId: null, title: '새 지식' }, relatedIds: [], ...meta };
  setResponses(sb, [{ raw: JSON.stringify({ type: 'result', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify(info)}` }) }]);
}

/** 질문 보내기 → 답(marker가 든 칸)과 카드 버튼이 뜨면(자동 저장까지 끝난 뒤다) 그 문답 칸을 돌려준다 */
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

/** 앱의 저장 경로로 지식을 심고 화면을 다시 읽는다. [[제목, [[질문, 답], ...], 상위 제목?], ...] → {제목: id} */
async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, qas, parent] of items) {
      for (const [question, answer] of qas) {
        const mode = out[title] ? 'append' : parent ? 'branch' : 'new';
        const targetId = out[title] || out[parent] || null;
        out[title] = await window.api.save({ mode, targetId, title, question, answer, situation: '실내' });
      }
    }
    return out;
  }, list);
  await reload(page);
  return ids;
}
/** 문답 1개짜리 지식: 제목과 상위 제목 */
const k = (title, parent) => [title, [[`${title} 질문`, `${title} 답`]], parent];

const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
const remove = (page, nodeId) => page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), nodeId);

async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
}

/** 지도에서 노드를 눌러 지식 창을 연다 */
async function openKp(app, page, title) {
  await openMap(page);
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), node(page, title).click()]);
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList li').first().waitFor();
  return kp;
}

/** read()가 want가 될 때까지 기다려 단언용 값을 돌려준다(안 되면 마지막 값) */
async function settle(read, want, ms = 3000) {
  let got;
  await until(async () => isDeepStrictEqual(got = await read(), want), '', ms).catch(() => {});
  return got;
}
const texts = (locator, want) => settle(async () => (await locator.allInnerTexts()).map((t) => t.trim()), want);

/** 지금 지도의 {제목: 상위 제목 | null} */
const parents = (page, want) => settle(() => page.evaluate(async () => {
  const { nodes } = await window.api.listMap();
  return Object.fromEntries(nodes.map((n) => [n.title, nodes.find((p) => p.id === n.parentId)?.title ?? null]));
}), want);

/** 지도에 그려진 가지 선 id('상위id>하위id') 정렬 목록 */
const edges = (page, want) => settle(async () => (await page.locator('.react-flow__edge').evaluateAll((els) => els.map((e) => e.getAttribute('data-id')))).sort(), want);
const line = (ids, from, to) => `${ids[from]}>${ids[to]}`;

const moved = (sb) => sql(sb.db, 'select count(*) from reparents').out;

/** 노드 우클릭 → 상위 바꾸기 → 폼. 노드가 지도 밖에 있지 않게 배율을 40%로 낮춘다 */
async function reparentForm(page, title) {
  await openMap(page);
  await page.fill('#zRange', '40');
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

// ---- 항목 1: 지식의 상위 바꾸기

test('T60 상위 바꾸기: 최상위로 보내고 다른 지식 아래로 옮기면 지도 선이 바뀌고 다시 켜도 남는다', O, async () => {
  const sb = sandbox();
  let ids;
  await withApp(async ({ page }) => {
    ids = await seed(page, [k('부모 지식'), k('자식 지식', '부모 지식'), k('다른 지식')]);
    await openMap(page);
    const start = [line(ids, '부모 지식', '자식 지식')];
    assert.deepEqual(await edges(page, start), start);
    await node(page, '자식 지식').click({ button: 'right' });
    assert.equal((await page.locator('#nodeMenu #reparent').innerText()).trim(), '상위 바꾸기');
    await page.keyboard.press('Escape');

    await toTop(page, '자식 지식');
    const top = { '부모 지식': null, '자식 지식': null, '다른 지식': null };
    assert.deepEqual(await parents(page, top), top);
    assert.deepEqual(await edges(page, []), []);
    assert.equal(moved(sb), '1');

    await under(page, '자식 지식', '다른 지식');
    const after = { ...top, '자식 지식': '다른 지식' };
    assert.deepEqual(await parents(page, after), after);
    const end = [line(ids, '다른 지식', '자식 지식')];
    assert.deepEqual(await edges(page, end), end);
    assert.equal(moved(sb), '2');
    // 추가 전용: 처음 만든 상위 기록은 그대로 두고 문답도 그대로다
    assert.equal(sql(sb.db, `select parent_id from nodes where id = '${ids['자식 지식']}'`).out, ids['부모 지식']);
    assert.equal(sql(sb.db, 'select count(*) from entries').out, '3');
  }, sb);
  await withApp(async ({ page }) => {
    await openMap(page);
    const after = { '부모 지식': null, '자식 지식': '다른 지식', '다른 지식': null };
    assert.deepEqual(await parents(page, after), after);
    const end = [line(ids, '다른 지식', '자식 지식')];
    assert.deepEqual(await edges(page, end), end);
  }, sb);
  assert.equal(calls(sb).length, 0);
});

test('T61 후보에는 자기와 자손이 없고, 취소하면 그대로이며, 후보가 없으면 바꾸기가 꺼진다', O, () => withApp(async ({ sb, page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ids = await seed(page, [k('뿌리'), k('가지', '뿌리'), k('잎', '가지'), k('형제', '뿌리'), k('남남')]);
  const form = await reparentForm(page, '가지');
  await form.getByRole('button', { name: '붙일 지식' }).click();
  assert.deepEqual((await form.getByRole('option').allInnerTexts()).map((t) => t.trim()).sort(), ['남남', '뿌리', '형제']);
  await form.getByRole('button', { name: '붙일 지식' }).click(); // 목록 닫기
  await form.getByRole('button', { name: '취소', exact: true }).click();
  await form.waitFor({ state: 'detached' });
  assert.equal(moved(sb), '0');

  await remove(page, ids['남남']);
  await reload(page);
  const root = await reparentForm(page, '뿌리');
  assert.equal(await root.getByRole('button', { name: '바꾸기', exact: true }).isDisabled(), true);
  assert.equal(await root.getByRole('button', { name: '최상위로', exact: true }).isVisible(), true);
  await root.getByRole('button', { name: '취소', exact: true }).click();
  await root.waitFor({ state: 'detached' });
  const same = { '뿌리': null, '가지': '뿌리', '잎': '가지', '형제': '뿌리' };
  assert.deepEqual(await parents(page, same), same);
  assert.equal(moved(sb), '0');
  assert.deepEqual(errors, []);
}));

test('T62 상위를 바꾸면 열린 지식 창의 하위 가지 목록이 토글을 켠 채 바로 갱신된다', O, () => withApp(async ({ app, page }) => {
  await seed(page, [k('뿌리 지식'), k('자식 지식', '뿌리 지식'), k('손자 지식', '자식 지식'), k('새 상위')]);
  const kp = await openKp(app, page, '뿌리 지식');
  const subs = kp.locator('#kpList h2.sub');
  const both = ['자식 지식', '손자 지식'];
  await kp.click('#kpTree');
  assert.deepEqual(await texts(subs, both), both);

  await under(page, '자식 지식', '새 상위');
  assert.deepEqual(await texts(subs, []), []);
  assert.equal(await kp.locator('#kpTree').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await texts(kp.locator('#kpList .q'), ['뿌리 지식 질문']), ['뿌리 지식 질문']);

  await under(page, '자식 지식', '뿌리 지식');
  assert.deepEqual(await texts(subs, both), both);
  assert.equal(await kp.locator('#kpTree').getAttribute('aria-pressed'), 'true');
}));

test('T63 reparent(nodeId, parentId): 자기·자손·없는 지식·빠진 인자는 거절하고 아무것도 바꾸지 않는다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('뿌리'), k('가지', '뿌리'), k('잎', '가지'), k('남남'), k('지운 지식')]);
  await remove(page, ids['지운 지식']);
  const [a, b, c, d, gone] = ['뿌리', '가지', '잎', '남남', '지운 지식'].map((t) => ids[t]);
  const outcome = await page.evaluate(async ([a, b, c, gone]) => {
    // 자기 자신, 자손, 손자, 없는 상위, 없는 지식, 빠진 인자 둘, 빈 값, SQL 조각, 숫자, 지운 상위, 지운 지식
    const bad = [[b, b], [a, b], [a, c], [b, 'no-such'], ['no-such', a], [undefined, a], [b], [b, ''], [b, "x' or 1=1 --"], [b, 7], [b, gone], [gone, null]];
    const out = [];
    for (const [i, args] of bad.entries()) out.push(await window.api.reparent(...args).then(() => `받음: ${i}`, () => 'rejected'));
    return out;
  }, [a, b, c, gone]);
  assert.deepEqual(outcome, Array(12).fill('rejected'));
  assert.equal(moved(sb), '0');
  const same = { '뿌리': null, '가지': '뿌리', '잎': '가지', '남남': null };
  assert.deepEqual(await parents(page, same), same);

  // 올바른 호출은 받고 마지막 것이 유효하다
  await page.evaluate(async ([from, to]) => { await window.api.reparent(from, null); await window.api.reparent(from, to); }, [b, d]);
  const after = { ...same, '가지': '남남' };
  assert.deepEqual(await parents(page, after), after);
  assert.equal(moved(sb), '2');
}));

// ---- 항목 2: 새 지식이 기존 최상위 지식을 아래로 모은다

const GATHER = '새 지식이 기존 최상위 지식들의 상위 개념이면 그 id를 children에';
const newTopic = (title, children) => ({ placement: { mode: 'new', targetId: null, title }, children });
const savedAt = (turn, want) => texts(turn.locator('.savedAt'), [want]);

test('T64 새 주제에 children이 오면 그 최상위 지식들이 새 지식 아래로 모이고 위치 글에 개수가 보인다', O, async () => {
  const sb = sandbox();
  const after = { 'TCP 연결': 'TCP 개념', '혼잡 제어': 'TCP 개념', '타임 대기': 'TCP 연결', 'TCP 개념': null };
  await withApp(async ({ page }) => {
    const ids = await seed(page, [k('TCP 연결'), k('혼잡 제어'), k('타임 대기', 'TCP 연결')]);
    respond(sb, '신뢰성 있는 전송 규약이에요.', newTopic('TCP 개념', [ids['TCP 연결'], ids['혼잡 제어']]));
    const turn = await ask(page, 'TCP가 뭐야?', '신뢰성 있는');
    const prompt = calls(sb).at(-1).args[1];
    assert.ok(prompt.includes('"children"'), 'JSON 형식에 children이 없다');
    assert.ok(prompt.includes(GATHER), 'children 지시가 없다');
    const want = '새 주제 · 「TCP 연결」 등 2개를 아래로 모음';
    assert.deepEqual(await savedAt(turn, want), [want]);
    assert.deepEqual(await parents(page, after), after);
    assert.equal(moved(sb), '2');
    await openMap(page);
    const now = await page.evaluate(async () => Object.fromEntries((await window.api.listMap()).nodes.map((n) => [n.title, n.id])));
    const lines = [line(now, 'TCP 개념', 'TCP 연결'), line(now, 'TCP 개념', '혼잡 제어'), line(now, 'TCP 연결', '타임 대기')].sort();
    assert.deepEqual(await edges(page, lines), lines);
  }, sb);
  await withApp(async ({ page }) => {
    assert.deepEqual(await parents(page, after), after);
  }, sb);
});

test('T65 새 가지로 저장할 때도 children 하나를 아래로 옮기고 위치 글에 그 제목이 보인다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('네트워크'), k('혼잡 제어')]);
  respond(sb, '전송 계층 규약이에요.', { placement: { mode: 'branch', targetId: ids['네트워크'], title: 'TCP 개념' }, children: [ids['혼잡 제어']] });
  const turn = await ask(page, 'TCP는요?', '전송 계층');
  const want = '「네트워크」 아래 새 가지 · 「혼잡 제어」을 아래로 모음';
  assert.deepEqual(await savedAt(turn, want), [want]);
  const after = { '네트워크': null, '혼잡 제어': 'TCP 개념', 'TCP 개념': '네트워크' };
  assert.deepEqual(await parents(page, after), after);
  assert.equal(moved(sb), '1');
}));

test('T66 없는 id·최상위가 아닌 id·잘못된 값·중복·순환이 되는 id는 children에서 무시한다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('갑'), k('을'), k('병', '갑')]);
  respond(sb, '첫 답.', newTopic('모음', ['no-such', ids['병'], 7, null, ids['을'], ids['을']]));
  const first = await ask(page, '첫 질문', '첫 답');
  const gathered = '새 주제 · 「을」을 아래로 모음';
  assert.deepEqual(await savedAt(first, gathered), [gathered]);
  const base = { '갑': null, '을': '모음', '병': '갑', '모음': null };
  assert.deepEqual(await parents(page, base), base);
  assert.equal(moved(sb), '1');

  // 병(갑의 자손) 아래에 만들면서 갑을 옮기면 순환이다
  respond(sb, '둘째 답.', { placement: { mode: 'branch', targetId: ids['병'], title: '깊은 가지' }, children: [ids['갑']] });
  const second = await ask(page, '둘째 질문', '둘째 답');
  assert.deepEqual(await savedAt(second, '「병」 아래 새 가지'), ['「병」 아래 새 가지']);
  // 붙일 곳 자신을 옮겨도 순환이다
  respond(sb, '셋째 답.', { placement: { mode: 'branch', targetId: ids['갑'], title: '얕은 가지' }, children: [ids['갑']] });
  const third = await ask(page, '셋째 질문', '셋째 답');
  assert.deepEqual(await savedAt(third, '「갑」 아래 새 가지'), ['「갑」 아래 새 가지']);
  const after = { ...base, '깊은 가지': '병', '얕은 가지': '갑' };
  assert.deepEqual(await parents(page, after), after);
  assert.equal(moved(sb), '1');
}));

test('T67 덧붙임이거나 children이 배열이 아니면 아무것도 옮기지 않고 저장한다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('갑'), k('을')]);
  respond(sb, '덧붙인 답.', { placement: { mode: 'append', targetId: ids['갑'], title: '' }, children: [ids['을']] });
  const turn = await ask(page, '덧붙일 질문', '덧붙인 답');
  assert.deepEqual(await savedAt(turn, '「갑」에 덧붙임'), ['「갑」에 덧붙임']);
  for (const [i, children] of [ids['을'], { id: ids['을'] }, 3, null, []].entries()) {
    const marker = `이상한 답 ${i}번.`;
    respond(sb, marker, newTopic(`이상 ${i}`, children));
    const t = await ask(page, `이상한 질문 ${i}`, marker);
    assert.deepEqual(await savedAt(t, '새 주제'), ['새 주제'], JSON.stringify(children));
  }
  assert.equal(await page.locator('#log .err').count(), 0);
  assert.equal(moved(sb), '0');

  // 같은 id라도 새 주제에 배열로 오면 옮긴다
  respond(sb, '정상 답.', newTopic('상위', [ids['을']]));
  const ok = await ask(page, '정상 질문', '정상 답');
  const want = '새 주제 · 「을」을 아래로 모음';
  assert.deepEqual(await savedAt(ok, want), [want]);
  assert.equal(moved(sb), '1');
}));

test('T68 저장 카드는 누를 때 children을 옮기고, 지워진 지식·순환·덧붙임으로 바꾼 경우는 무시한다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('갑'), k('을'), k('정')]);
  const save = async (turn, place) => {
    await turn.locator('.cardBtn').click();
    if (place) {
      await turn.getByRole('button', { name: '붙일 곳' }).click();
      await turn.getByRole('option', { name: place, exact: true }).click();
    }
    await turn.locator('.card').getByRole('button', { name: '저장', exact: true }).click();
  };
  respond(sb, '카드 하나 답.', { ...newTopic('모음', [ids['갑'], ids['을']]), knowledge: false });
  const one = await ask(page, '카드 질문 1', '카드 하나 답');
  assert.equal(moved(sb), '0');
  assert.equal(await one.locator('.savedAt').count(), 0);
  await remove(page, ids['을']);
  await save(one);
  const gathered = '새 주제 · 「갑」을 아래로 모음';
  assert.deepEqual(await savedAt(one, gathered), [gathered]);
  assert.equal(moved(sb), '1');

  respond(sb, '카드 둘 답.', { ...newTopic('둘째 모음', [ids['정']]), knowledge: false });
  const two = await ask(page, '카드 질문 2', '카드 둘 답');
  await save(two, '정 아래 새 가지');
  assert.deepEqual(await savedAt(two, '「정」 아래 새 가지'), ['「정」 아래 새 가지']);

  respond(sb, '카드 셋 답.', { ...newTopic('셋째 모음', [ids['정']]), knowledge: false });
  const three = await ask(page, '카드 질문 3', '카드 셋 답');
  await save(three, '정에 덧붙임');
  assert.deepEqual(await savedAt(three, '「정」에 덧붙임'), ['「정」에 덧붙임']);
  const after = { '갑': '모음', '정': null, '모음': null, '둘째 모음': '정' };
  assert.deepEqual(await parents(page, after), after);
  assert.equal(moved(sb), '1');
}));

// ---- 항목 3: 점검에서 헷갈린 것만

const STUDY = [
  ['점검 지식', [['첫째 질문', '첫째 답'], ['둘째 질문', '둘째 답']]],
  ['다른 지식', [['다른 질문', '다른 답']]],
];
const TREE = [
  ['뿌리 지식', [['뿌리 질문1', '뿌리 답1'], ['뿌리 질문2', '뿌리 답2']]],
  ['자식 하나', [['하나 질문1', '하나 답1'], ['하나 질문2', '하나 답2']], '뿌리 지식'],
  ['자식 둘', [['둘 질문', '둘 답']], '뿌리 지식'],
  ['손자 지식', [['손자 질문', '손자 답']], '자식 하나'],
  ['남남 지식', [['남남 질문', '남남 답']]],
];
const NONE = '헷갈린 문답이 없어요';

/** 지식의 문답 번호(순서대로)에 점검 결과를 남긴다 */
const grade = (page, nodeId, i, result) => page.evaluate(async ([id, n, r]) => {
  const list = await window.api.getTimeline(id);
  await window.api.grade(list[n].id, r);
}, [nodeId, i, result]);

const shown = (kp, sel) => kp.locator(`#kpList ${sel}:visible`);
const listed = (kp) => kp.locator('#kpList h2.sub:visible, #kpList .q:visible');
const reveal = (kp) => kp.locator('#kpList').getByRole('button', { name: '답 보기', exact: true });
const entry = (kp, q) => kp.locator('#kpList li:has(> .q)').filter({ has: kp.locator(':scope > .q', { hasText: q }) });
const noneShown = (kp, want) => settle(() => kp.getByText(NONE).isVisible(), want);

test('T69 점검을 켜면 헷갈린 것만 토글이 보이고, 켜면 헷갈린 문답만 남으며 점검을 끄면 전체가 보인다', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, STUDY);
  await grade(page, ids['점검 지식'], 1, 'unsure');
  const kp = await openKp(app, page, '점검 지식');
  const only = kp.locator('#kpUnsure');
  const both = ['첫째 질문', '둘째 질문'];
  assert.equal(await only.count(), 0);
  await kp.click('#kpQuiz');
  assert.equal((await only.innerText()).trim(), '헷갈린 것만');
  assert.equal(await only.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await texts(shown(kp, '.q'), both), both);

  await only.click();
  assert.equal(await only.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await texts(shown(kp, '.q'), ['둘째 질문']), ['둘째 질문']);
  assert.deepEqual(await texts(shown(kp, '.a'), []), []);
  assert.equal(await reveal(kp).count(), 1);
  assert.ok((await entry(kp, '둘째 질문').locator('.meta').innerText()).includes('덧붙임 1'), '걸러도 문답 번호는 그대로');
  assert.equal(await noneShown(kp, false), false);
  await only.click();
  assert.equal(await only.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await texts(shown(kp, '.q'), both), both);

  await only.click();
  await kp.click('#kpQuiz');
  assert.equal(await only.count(), 0);
  assert.deepEqual(await texts(shown(kp, '.q'), both), both);
  assert.deepEqual(await texts(shown(kp, '.a'), ['첫째 답', '둘째 답']), ['첫째 답', '둘째 답']);
  await kp.click('#kpQuiz');
  assert.equal(await only.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await texts(shown(kp, '.q'), both), both);
  assert.equal(calls(sb).length, 0);
}));

test('T70 하위 가지 포함과 함께면 자손의 헷갈린 문답까지 보이고 대상 없는 묶음 머리는 숨는다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, TREE);
  await grade(page, ids['뿌리 지식'], 0, 'know');
  await grade(page, ids['뿌리 지식'], 1, 'unsure');
  await grade(page, ids['자식 하나'], 0, 'unsure');
  await grade(page, ids['자식 하나'], 0, 'know'); // 마지막 결과가 알았어라 대상이 아니다
  await grade(page, ids['손자 지식'], 0, 'unsure');
  await grade(page, ids['남남 지식'], 0, 'unsure'); // 자손이 아니다
  const kp = await openKp(app, page, '뿌리 지식');
  await kp.click('#kpQuiz');
  await kp.click('#kpUnsure');
  assert.deepEqual(await texts(listed(kp), ['뿌리 질문2']), ['뿌리 질문2']);

  await kp.click('#kpTree');
  const both = ['뿌리 질문2', '손자 지식', '손자 질문'];
  assert.deepEqual(await texts(listed(kp), both), both);
  assert.equal(await reveal(kp).count(), 2);
  await kp.click('#kpTree');
  assert.deepEqual(await texts(listed(kp), ['뿌리 질문2']), ['뿌리 질문2']);
  await kp.click('#kpTree');
  await kp.click('#kpUnsure');
  const all = ['뿌리 질문1', '뿌리 질문2', '자식 하나', '하나 질문1', '하나 질문2', '손자 지식', '손자 질문', '자식 둘', '둘 질문'];
  assert.deepEqual(await texts(listed(kp), all), all);
}));

test('T71 헷갈린 문답이 없으면 안내 글을 보이고, 대상이 생기거나 토글을 끄면 사라진다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, TREE);
  await grade(page, ids['손자 지식'], 0, 'unsure');
  const kp = await openKp(app, page, '뿌리 지식');
  await kp.click('#kpQuiz');
  assert.equal(await noneShown(kp, false), false);
  await kp.click('#kpUnsure');
  assert.equal(await noneShown(kp, true), true);
  assert.deepEqual(await texts(listed(kp), []), []);
  assert.equal(await reveal(kp).count(), 0);

  await kp.click('#kpTree');
  assert.deepEqual(await texts(listed(kp), ['손자 지식', '손자 질문']), ['손자 지식', '손자 질문']);
  assert.equal(await noneShown(kp, false), false);
  await kp.click('#kpTree');
  assert.equal(await noneShown(kp, true), true);
  await kp.click('#kpUnsure');
  assert.equal(await noneShown(kp, false), false);
  assert.deepEqual(await texts(listed(kp), ['뿌리 질문1', '뿌리 질문2']), ['뿌리 질문1', '뿌리 질문2']);
}));

test('T72 걸러 보는 중 알았어를 눌러도 남고, 토글을 다시 켜거나 창을 다시 열면 빠진다(AI 호출 없음)', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, STUDY);
  await grade(page, ids['점검 지식'], 1, 'unsure');
  /** 점검 → 헷갈린 것만 → 둘째 답을 펼쳐 알았어 → 기록이 화면에 반영된 뒤에도 남는지 확인 */
  const known = async (kp) => {
    await kp.click('#kpQuiz');
    await kp.click('#kpUnsure');
    await entry(kp, '둘째 질문').getByRole('button', { name: '답 보기', exact: true }).click();
    await entry(kp, '둘째 질문').locator('.know').click();
    await until(async () => !(await entry(kp, '둘째 질문').locator('.meta').innerText()).includes('헷갈림'), '알았어가 반영되지 않았다', 3000);
    assert.deepEqual(await texts(page.locator('.react-flow__node.weak b'), []), []);
    await sleep(300);
    assert.deepEqual(await texts(shown(kp, '.q'), ['둘째 질문']), ['둘째 질문']);
    assert.deepEqual(await texts(shown(kp, '.a'), ['둘째 답']), ['둘째 답']);
    assert.equal(await noneShown(kp, false), false);
  };
  let kp = await openKp(app, page, '점검 지식');
  await known(kp);
  await kp.click('#kpTree'); // 헷갈린 것만을 다시 켠 것이 아니므로 남는다
  assert.deepEqual(await texts(shown(kp, '.q'), ['둘째 질문']), ['둘째 질문']);
  await kp.click('#kpUnsure');
  await kp.click('#kpUnsure');
  assert.deepEqual(await texts(shown(kp, '.q'), []), []);
  assert.equal(await noneShown(kp, true), true);

  await grade(page, ids['점검 지식'], 1, 'unsure');
  await kp.close();
  kp = await openKp(app, page, '점검 지식');
  await known(kp);
  await kp.close();
  kp = await openKp(app, page, '점검 지식');
  await kp.click('#kpQuiz');
  await kp.click('#kpUnsure');
  assert.equal(await noneShown(kp, true), true);
  assert.deepEqual(await texts(shown(kp, '.q'), []), []);
  assert.equal(calls(sb).length, 0);
}));
