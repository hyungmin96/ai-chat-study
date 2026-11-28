// 개선 회차 18 작업 7·항목 35~39 지식 창 옆 칸 (T116~T129). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, sql, until, sleep, useSonnet } from './helpers.mjs';

const O = { timeout: 90000 };

async function withApp(fn) {
  const sb = sandbox();
  setResponses(sb, [{ raw: '', exit: 1 }]);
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

const eq = async (read, want, msg = '값이 다르다') => {
  let got;
  await until(async () => isDeepStrictEqual(got = await read(), want), '', 5000).catch(() => {});
  assert.deepEqual(got, want, msg);
};
const texts = (loc, want, msg) => eq(async () => (await loc.allInnerTexts()).map((t) => t.trim()), want, msg);
const count = (loc, n, msg) => eq(() => loc.count(), n, msg);

/** [[제목, 상위 제목?], ...]를 심는다 → {제목: id}. 문답은 `제목 질문`·`제목 답` */
const seed = (page, list) => page.evaluate(async (items) => {
  const out = {};
  for (const [title, parent] of items) {
    out[title] = await window.api.save({ mode: parent ? 'branch' : 'new', targetId: out[parent] || null, title, question: `${title} 질문`, answer: `${title} 답`, situation: '실내' });
  }
  return out;
}, list);
/** [[출발, 도착, 관계 이름?], ...] 순서대로 잇는다 */
const link = (page, ids, list) => page.evaluate(async (items) => {
  for (const [source, target, name] of items) {
    await window.api.link({ source, target, sourceHandle: 'r', targetHandle: 'l' });
    if (name) await window.api.nameLink(source, target, name);
  }
}, list.map(([a, b, name]) => [ids[a], ids[b], name]));
const listMap = (page) => page.evaluate(() => window.api.listMap());

/** 지식 창을 열고(이미 있으면 다시 쓰고) 그 지식이 보일 때까지 기다린다 */
async function openKp(app, page, ids, title) {
  const open = () => app.windows().find((w) => w.url().includes('node='));
  await page.evaluate((id) => window.api.openNode(id), ids[title]);
  await until(async () => open(), '지식 창', 5000);
  const kp = open();
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpTitle', { hasText: title }).waitFor();
  await kp.locator('#kpList li').first().waitFor();
  return kp;
}
async function openMap(page) {
  await page.reload();
  await page.locator('#q').waitFor();
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
  if ((await page.getAttribute('#chatFold', 'aria-expanded')) === 'true') await page.click('#chatFold');
  await sleep(300);
}
const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });

/** 기준 지식의 연관 목록 [제목, 오른쪽 글] */
const rows = (scope) => scope.locator('.rel button').evaluateAll((els) => els.map((el) => [...el.children].map((c) => c.innerText.trim())));
const rel = (scope, title) => scope.locator('.rel button').filter({ hasText: title });
const base = (kp) => kp.locator('#kp');
const cells = (kp) => kp.locator('#kpSide .cell');
const cell = (kp, title) => cells(kp).filter({ has: kp.locator('h2', { hasText: new RegExp(`^${title}$`) }) });
const heads = (kp, want, msg) => texts(kp.locator('#kpSide .cell h2'), want, msg);
const add = async (kp, title) => { await rel(base(kp), title).click(); await cell(kp, title).waitFor(); };

/** 지식 창의 위치·크기와 그 화면의 작업 영역 */
const win = (app) => app.evaluate(({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('node='));
  const bounds = w.getBounds();
  return { bounds, area: screen.getDisplayMatching(bounds).workArea };
});
const setWin = (app, patch) => app.evaluate(({ BrowserWindow }, p) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('node='));
  w.setBounds({ ...w.getBounds(), ...p });
}, patch);
/** 칸 n개일 때의 창 [x, width, height] */
const grown = ({ bounds, area }, n) => {
  const b = Math.min(bounds.width, area.width - 360);
  const cols = Math.max(1, Math.floor((area.width - b) / 360));
  const width = Math.min(area.width, b + Math.min(n, cols) * 420);
  return [Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)), width, bounds.height];
};
const frame = async (app) => { const { bounds: b } = await win(app); return [b.x, b.width, b.height]; };

const STAR = [['중심'], ['하나'], ['둘'], ['셋']];
const STAR_LINKS = [['중심', '하나', '비교'], ['둘', '중심', '바탕'], ['중심', '셋']];
async function star(app, page) {
  const ids = await seed(page, STAR);
  await link(page, ids, STAR_LINKS);
  return { ids, kp: await openKp(app, page, ids, '중심') };
}

test('T116 35 선으로 이어 들어온 지식의 문답은 창에 섞이지 않고 저장 내용은 그대로다 (필수)', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, [['받는'], ['주는']]);
  await link(page, ids, [['주는', '받는', '바탕']]);
  const kp = await openKp(app, page, ids, '받는');
  await texts(kp.locator('#kpList .q'), ['받는 질문']);
  assert.equal(await kp.getByText('에서 연결').count(), 0);
  assert.deepEqual(await page.evaluate((id) => window.api.getTimeline(id).then((l) => l.map((e) => e.question)), ids['받는']), ['받는 질문']);
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '2');
  assert.equal(sql(sb.db, 'select count(*) from links').out, '1');
}));

test('T117 36 연관 지식 목록: 직접 이은 선만 만든 순으로, 관계 이름·방향. 없으면 구역이 없다 (필수)', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [['중심'], ['자식', '중심'], ['하나'], ['둘'], ['셋'], ['남남']]);
  await link(page, ids, [...STAR_LINKS, ['하나', '남남', '먼 선']]);
  const kp = await openKp(app, page, ids, '중심');
  await eq(() => rows(base(kp)), [['하나', '비교 →'], ['둘', '바탕 ←'], ['셋', '→']], '목록');
  await texts(kp.locator('#kp .rel > small'), ['연관 지식 3']);
  assert.equal(await kp.locator('#kpSide').count(), 0);
  await openKp(app, page, ids, '자식');
  await count(kp.locator('.rel'), 0, '상하위만 있으면 목록 없음');
}));

test('T118 37 연관 지식을 누르면 옆 칸에 그 지식의 문답이 읽기 전용으로 뜨고 점검 중에도 답이 보인다 (필수)', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, STAR);
  await link(page, ids, STAR_LINKS);
  await page.evaluate((i) => window.api.review({ ids: [i], step: '1/1' }), ids['중심']); // 답을 가린 점검 창으로 연다
  const kp = await openKp(app, page, ids, '중심');
  await add(kp, '하나');
  const one = cell(kp, '하나');
  await texts(one.locator('.q'), ['하나 질문']);
  await texts(one.locator('.a'), ['하나 답']);
  await count(one.locator('.meta'), 1, '날짜 줄');
  assert.match(await one.locator('.meta').innerText(), /^\d{4}\. /);
  await eq(() => rows(one), [['중심', '지금 보는 지식']], '칸의 연관 목록');
  assert.equal(await rel(one, '중심').isDisabled(), true);
  await count(one.locator('button'), 2, '✕와 연관 줄뿐(편집·채점 없음)');
  await count(one.getByRole('button', { name: '옆 칸 닫기', exact: true }), 1, '✕');
  await count(kp.locator('#kp .a:visible'), 0, '기준 지식은 점검 중');
}));

test('T119 37 개수 제한 없이 더하고, 열린 지식을 다시 누르면 칸은 늘지 않고 강조한다. 칸의 연관 지식도 더한다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [...STAR, ['먼']]);
  await link(page, ids, [...STAR_LINKS, ['하나', '먼']]);
  const kp = await openKp(app, page, ids, '중심');
  assert.equal(await rel(base(kp), '하나').getAttribute('aria-pressed'), 'false');
  for (const t of ['하나', '둘', '셋']) await add(kp, t);
  await rel(cell(kp, '하나'), '먼').click();
  await heads(kp, ['하나', '둘', '셋', '먼']);
  assert.equal(await rel(base(kp), '하나').getAttribute('aria-pressed'), 'true');
  await count(kp.locator('#kpSide .cell.flash'), 0, '강조는 잠깐');
  await rel(base(kp), '하나').click();
  await count(cell(kp, '하나').and(kp.locator('.flash')), 1, '열린 칸 강조');
  await heads(kp, ['하나', '둘', '셋', '먼']);
  await eq(() => cell(kp, '하나').evaluate((el) => {
    const a = el.getBoundingClientRect(), g = el.parentElement.getBoundingClientRect();
    return a.top >= g.top - 1 && a.top < g.bottom;
  }), true, '그 칸으로 스크롤');
}));

test('T120 37 창은 오른쪽으로 넓어지고 화면 밖이면 왼쪽으로, 칸이 모두 닫히면 원래 너비·위치 (필수)', O, () => withApp(async ({ app, page }) => {
  const { kp } = await star(app, page);
  const { area } = await win(app);
  // 기본 너비 / 오른쪽 끝 / 화면에 360이 안 남는 너비
  for (const patch of [{ x: area.x }, { x: area.x + area.width - 960 }, { x: area.x, width: area.width }]) {
    await setWin(app, patch);
    await sleep(200);
    const start = await win(app);
    const home = await frame(app);
    await add(kp, '하나');
    await eq(() => frame(app), grown(start, 1), `칸 1 ${JSON.stringify(patch)}`);
    await add(kp, '둘');
    await eq(() => frame(app), grown(start, 2), `칸 2 ${JSON.stringify(patch)}`);
    await kp.click('#kpCloseAll');
    await eq(() => frame(app), home, `원래대로 ${JSON.stringify(patch)}`);
    await count(kp.locator('#kpSide'), 0, '오른쪽 영역 없음');
  }
}));

test('T121 37 칸이 열 수 이하면 영역 전체, 넘으면 절반씩이고 기준 지식은 왼쪽에 고정된다', O, () => withApp(async ({ app, page }) => {
  const { kp } = await star(app, page);
  const { area } = await win(app);
  await setWin(app, { x: area.x, width: area.width - 400 }); // 열 수 1
  await sleep(200);
  const heights = () => kp.locator('#kpCells').evaluate((g) => {
    const pad = parseFloat(getComputedStyle(g).paddingTop) + parseFloat(getComputedStyle(g).paddingBottom);
    return [...g.children].map((c) => Math.round((c.offsetHeight / (g.clientHeight - pad)) * 10) / 10);
  });
  await add(kp, '하나');
  await eq(heights, [1], '전체');
  await eq(() => kp.locator('#kp').evaluate((el) => Math.round(el.getBoundingClientRect().width)), area.width - 400, '왼쪽 너비');
  await add(kp, '둘');
  await add(kp, '셋');
  await eq(heights, [0.5, 0.5, 0.5], '절반씩');
  await kp.locator('#kpCells').evaluate((g) => { g.scrollTop = g.scrollHeight; });
  assert.ok(await kp.locator('#kpCells').evaluate((g) => g.scrollTop > 0), '오른쪽만 스크롤');
  assert.equal(await kp.locator('#kp').evaluate((el) => el.scrollTop + el.getBoundingClientRect().left), 0);
}));

test('T122 38 제목 줄을 두 번 누르면 크게·다시 원래, ✕와 옆 칸 모두 닫기 (필수)', O, () => withApp(async ({ app, page }) => {
  const { kp } = await star(app, page);
  const home = await frame(app);
  for (const t of ['하나', '둘', '셋']) await add(kp, t);
  const fill = () => cell(kp, '둘').evaluate((el) => {
    const a = el.getBoundingClientRect(), g = el.parentElement.getBoundingClientRect();
    return a.width > g.width - 30 && a.height > g.height - 30;
  });
  await cell(kp, '둘').locator('.ch').dblclick();
  await count(kp.locator('#kpSide .cell.big'), 1, '크게');
  await eq(fill, true, '오른쪽 영역 가득');
  await cell(kp, '둘').locator('.ch').dblclick();
  await count(kp.locator('#kpSide .cell.big'), 0, '원래');
  await cell(kp, '둘').getByRole('button', { name: '옆 칸 닫기', exact: true }).click();
  await heads(kp, ['하나', '셋']);
  assert.equal(await rel(base(kp), '둘').getAttribute('aria-pressed'), 'false');
  await texts(kp.locator('#kpCloseAll'), ['옆 칸 모두 닫기']);
  await kp.click('#kpCloseAll');
  await count(cells(kp), 0, '모두 닫기');
  await eq(() => frame(app), home, '원래 너비');
}));

test('T123 38 Esc는 크게 보기 해제 → 마지막에 연 칸부터 → 창 닫기', O, () => withApp(async ({ app, page }) => {
  const { kp } = await star(app, page);
  await add(kp, '둘');
  await add(kp, '하나');
  await cell(kp, '둘').locator('.ch').dblclick();
  await kp.keyboard.press('Escape');
  await count(kp.locator('#kpSide .cell.big'), 0, '크게 해제');
  await heads(kp, ['둘', '하나']);
  await kp.keyboard.press('Escape');
  await heads(kp, ['둘'], '마지막에 연 칸');
  await kp.keyboard.press('Escape');
  await count(cells(kp), 0, '남은 칸');
  assert.equal(kp.isClosed(), false);
  await sleep(200);
  await Promise.all([kp.waitForEvent('close', { timeout: 5000 }), kp.keyboard.press('Escape').catch(() => {})]);
}));

test('T124 38 지도에서 다른 지식을 누르면 옆 칸이 모두 닫히고 원래 너비가 된다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [['중심'], ['하나']]);
  await link(page, ids, [['중심', '하나']]);
  await openMap(page);
  const kp = await openKp(app, page, ids, '중심');
  const home = await frame(app);
  await add(kp, '하나');
  await node(page, '하나').dblclick();
  await kp.locator('#kpTitle', { hasText: '하나' }).waitFor();
  await count(cells(kp), 0, '칸 없음');
  await eq(() => frame(app), home, '원래 너비');
  await eq(() => rows(base(kp)), [['중심', '←']], '새 지식의 목록');
}));

test('T125 38 선을 긋고 이름을 바꾸고 끊거나 덧붙여 저장해도 옆 칸은 남고 목록이 바로 바뀐다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, STAR);
  await link(page, ids, STAR_LINKS);
  await page.evaluate((i) => window.api.review({ ids: [i], step: '1/1' }), ids['중심']); // 답을 가린 점검 창으로 연다
  const kp = await openKp(app, page, ids, '중심');
  await add(kp, '하나');
  const wide = await frame(app);
  await page.evaluate(([a, b]) => window.api.nameLink(a, b, '새 이름'), [ids['중심'], ids['하나']]);
  await eq(() => rows(base(kp)), [['하나', '새 이름 →'], ['둘', '바탕 ←'], ['셋', '→']], '이름 변경');
  await page.evaluate(([a, b]) => window.api.unlink(a, b), [ids['중심'], ids['하나']]);
  await eq(() => rows(base(kp)), [['둘', '바탕 ←'], ['셋', '→']], '끊기');
  await link(page, ids, [['하나', '중심', '다시']]);
  await eq(() => rows(base(kp)), [['둘', '바탕 ←'], ['셋', '→'], ['하나', '다시 ←']], '새 선');
  await page.evaluate((id) => window.api.save({ mode: 'append', targetId: id, title: '', question: '덧붙인 질문', answer: '덧붙인 답', situation: '' }), ids['하나']);
  await texts(cell(kp, '하나').locator('.q'), ['하나 질문', '덧붙인 질문']);
  await heads(kp, ['하나']);
  assert.deepEqual(await frame(app), wide);
  await count(kp.locator('#kpUnsure'), 1, '점검 창 유지');
}));

test('T126 38 삭제·합치기로 없어진 지식의 칸만 닫힌다', O, () => withApp(async ({ app, page }) => {
  const { ids, kp } = await star(app, page);
  const home = await frame(app);
  for (const t of ['하나', '둘', '셋']) await add(kp, t);
  await page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), ids['둘']);
  await heads(kp, ['하나', '셋'], '삭제');
  await page.evaluate(([a, b]) => window.api.relocate({ nodeId: a, whole: true, mode: 'append', targetId: b }), [ids['하나'], ids['셋']]);
  await heads(kp, ['셋'], '합치기');
  await texts(cell(kp, '셋').locator('.q'), ['셋 질문', '하나 질문']);
  await page.evaluate((id) => window.api.removeMany([id]), ids['셋']);
  await count(cells(kp), 0, '여러 개 삭제');
  await eq(() => frame(app), home, '원래 너비');
  await texts(kp.locator('#kpTitle'), ['중심']);
}));

test('T127 36 떠올리는 중에 연 창에는 연관 지식 목록이 없고, 끝내면 나타난다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [['중심'], ['하나']]);
  await link(page, ids, [['중심', '하나']]);
  await page.evaluate((id) => window.api.openNode(id, true), ids['중심']);
  await until(async () => app.windows().some((w) => w.url().includes('node=')), '지식 창', 5000);
  const kp = app.windows().find((w) => w.url().includes('node='));
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList li').first().waitFor();
  await sleep(300);
  assert.equal(await kp.locator('.rel').count(), 0);
  await page.evaluate(() => window.api.practice(false));
  await eq(() => rows(base(kp)), [['하나', '→']], '끝난 뒤');
}));

test('T128 39 삭제하면 받는 지식에 복사본이 생기지 않고 선만 지워진다 (필수)', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['주는'], ['받는'], ['여럿'], ['원본']]);
  await link(page, ids, [['주는', '받는'], ['여럿', '받는'], ['원본', '받는']]);
  await page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), ids['주는']);
  await page.evaluate((id) => window.api.removeMany([id]), ids['여럿']);
  const questions = () => sql(sb.db, 'select question from entries order by id').out.split('\n');
  assert.deepEqual(questions(), ['받는 질문', '원본 질문']);
  assert.equal(sql(sb.db, 'select count(*) from links').out, '1');
  // 직접 복사한 내용은 체크하면 지금처럼 지운다
  await page.evaluate(({ from, to }) => window.api.save({ mode: 'append', targetId: from, title: '', question: '복사할 질문', answer: '복사할 답', situation: '' })
    .then(async () => {
      const list = await window.api.getTimeline(from);
      await window.api.transfer({ nodeId: from, entryId: list[1].id, to, copy: true });
    }), { from: ids['원본'], to: ids['받는'] });
  await openMap(page);
  await node(page, '원본').click({ button: 'right' });
  await page.locator('#nodeMenu').getByRole('menuitem', { name: '삭제', exact: true }).click();
  const dlg = page.locator('#delDlg');
  await texts(dlg.locator('label'), ['이 문답이 나온 채팅 내용도 지우기', '다른 지식에 복사한 내용도 지우기']);
  await dlg.locator('input[name=spread]').check();
  await dlg.getByRole('button', { name: '삭제', exact: true }).click();
  await eq(() => questions(), ['받는 질문'], '복사본까지 삭제');
  assert.deepEqual((await listMap(page)).nodes.map((n) => n.title), ['받는']);
}));
