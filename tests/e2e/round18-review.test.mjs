// 개선 회차 18 작업 5·항목 22~27 오늘 복습 (T89~T99). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
// 지난 날짜의 점검 기록은 sqlite3로 임시 DB에 넣는다(grades·node_grades는 추가 전용).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep, useSonnet } from './helpers.mjs';

const O = { timeout: 90000 };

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
/** 오늘에서 ago일 전 정오 */
const at = (ago) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ago); return d.toISOString(); };

/** list: [[제목, [[며칠 전, 'q'|'t', 'know'|'unsure'], ...]], ...] 순서대로 지식을 만들고 점검 기록을 넣는다 → {제목: id} */
async function seed(sb, page, list) {
  const made = await page.evaluate(async (titles) => {
    const out = [];
    for (const title of titles) {
      const id = await window.api.save({ mode: 'new', targetId: null, title, question: `${title} 질문`, answer: `${title} 답`, situation: '실내' });
      out.push([title, id, (await window.api.getTimeline(id))[0].id]);
    }
    return out;
  }, list.map(([t]) => t));
  const events = list.flatMap(([title, ev = []]) => ev.map((e) => [title, ...e])).sort((a, b) => b[1] - a[1]);
  const rows = events.map(([title, ago, target, result]) => {
    const [, id, entry] = made.find(([t]) => t === title);
    return target === 't'
      ? `insert into node_grades(node_id, result, created_at) values ('${id}', '${result}', '${at(ago)}');`
      : `insert into grades(entry_id, result, created_at) values (${entry}, '${result}', '${at(ago)}');`;
  });
  if (rows.length) { const r = sql(sb.db, rows.join('\n')); assert.equal(r.code, 0, r.err); }
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
  return Object.fromEntries(made.map(([t, id]) => [t, id]));
}
async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
  if ((await page.getAttribute('#chatFold', 'aria-expanded')) === 'true') await page.click('#chatFold');
  await sleep(300);
}
const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
const start = (page) => page.locator('#reviewStart');
const startText = (page, want) => eq(() => start(page).getAttribute('aria-label'), want, '`#reviewStart` 이름');
const bar = (page) => page.locator('#review');
const barText = (page, re) => until(async () => re.test(await bar(page).innerText()), `#review ${re}`, 5000);
const choices = (page) => page.locator('#reviewChoose button').allInnerTexts().then((l) => l.map((t) => t.trim()));
const current = (page) => page.locator('.react-flow__node.cur b').allInnerTexts();
const wins = (app) => app.windows().filter((w) => w.url().includes('node='));
/** 지식 창이 그 제목을 보여 줄 때까지 기다린다 */
async function win(app, title) {
  const w = await until(async () => wins(app)[0], '지식 창', 5000);
  w.setDefaultTimeout(5000);
  await until(async () => (await w.locator('#kpTitle').innerText({ timeout: 500 })) === title, `지식 창 ${title}`, 5000);
  return w;
}
const closed = (app) => eq(async () => wins(app).length, 0, '지식 창이 닫혀야 한다');
const quiz = async (w) => String(await w.locator('#kpUnsure').count() === 1); // 점검 창에만 있는 버튼

test('T89 22 예정일 계산: 3→7→14→30, 헷갈리면 다음 날, 이른 알았어·같은 날 정정', O, () => withApp(async ({ sb, page }) => {
  await seed(sb, page, [
    ['사흘', [[3, 'q', 'know']]], // 대상
    ['이틀', [[2, 'q', 'know']]],
    ['어제헷', [[1, 'q', 'unsure']]], // 대상
    ['오늘헷', [[0, 'q', 'unsure']]], // 내일
    ['이른', [[4, 'q', 'know'], [3, 'q', 'know'], [2, 'q', 'know'], [1, 'q', 'know']]], // 예정일 -1에 두 번째 단계 → +6
    ['둘째', [[10, 'q', 'know'], [7, 'q', 'know']]], // -7 + 7 = 오늘: 대상
    ['둘째전', [[9, 'q', 'know'], [6, 'q', 'know']]], // 내일
    ['제목헷', [[5, 't', 'unsure'], [3, 'q', 'know']]], // 제목이 아직 헷갈려 → -2: 대상
    ['같은날', [[1, 'q', 'unsure'], [1, 'q', 'know']]], // 하루 끝은 알았어 → +2
    ['초기화', [[20, 'q', 'know'], [17, 'q', 'know'], [10, 'q', 'unsure'], [3, 'q', 'know']]], // 처음부터: -3 + 3 = 대상
    ['삼십', [[60, 'q', 'know'], [57, 'q', 'know'], [50, 'q', 'know'], [36, 'q', 'know'], [6, 'q', 'know']]], // 3,7,14,30,30 → +24
    ['삼십됨', [[84, 'q', 'know'], [81, 'q', 'know'], [74, 'q', 'know'], [60, 'q', 'know'], [30, 'q', 'know']]], // -30 + 30 = 대상
    ['새것'],
  ]);
  await startText(page, '오늘 복습 6');
}));

test('T90 23·24 개수 선택·Esc·순서(헷갈림, 오래된 예정일, 만든 순)', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [
    ['가', [[4, 'q', 'know']]], ['나', [[9, 'q', 'know']]], ['다', [[2, 'q', 'unsure']]], ['라', [[9, 'q', 'know']]],
    ['마', [[5, 'q', 'unsure']]], ['바', [[3, 'q', 'know']]], ['사', [[6, 'q', 'know']]],
  ]);
  await startText(page, '오늘 복습 7');
  await start(page).click();
  await eq(() => choices(page), ['5개', '전부 7개'], '10개는 전체보다 작지 않아 숨김');
  await page.keyboard.press('Escape');
  await eq(() => page.locator('#reviewChoose').count(), 0, 'Esc로 닫기');
  assert.equal(await bar(page).count(), 0);
  await start(page).click();
  await page.getByRole('button', { name: '전부 7개' }).click();
  const order = ['마', '다', '나', '라', '사', '가', '바'];
  for (const [i, title] of order.entries()) {
    await eq(() => current(page), [title], `${i + 1}번째`);
    const w = await win(app, title);
    await eq(async () => (await w.locator('#reviewNext').innerText()).trim(), `다음 (${i + 1}/7)`);
    await w.click('#reviewNext');
  }
  await closed(app);
  await barText(page, /본 지식 7개 · 알았어 0개/);
}));

test('T91 23 고른 개수는 앱을 다시 켜도 기억', O, async () => {
  const sb = sandbox();
  await withApp(async ({ page }) => {
    await seed(sb, page, Array.from({ length: 12 }, (_, i) => [`지식${i}`, [[3, 'q', 'know']]]));
    await start(page).click();
    await eq(() => choices(page), ['5개', '10개', '전부 12개']);
    await page.getByRole('button', { name: '5개', exact: true }).click();
    await barText(page, /오늘 복습 1\/5/);
  }, sb);
  await withApp(async ({ page }) => {
    await openMap(page);
    await start(page).click();
    await eq(() => page.locator('#reviewChoose button[aria-pressed=true]').allInnerTexts(), ['5개']);
  }, sb);
});

test('T92 24 바로 시작·상태 줄·이어서·다음·끝 화면', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['가', [[5, 'q', 'know']]], ['나', [[4, 'q', 'know']]], ['다', [[3, 'q', 'know']]]]);
  await start(page).click();
  await barText(page, /오늘 복습 1\/3/);
  await eq(() => start(page).count(), 0, '복습 중에는 버튼 숨김');
  await eq(() => current(page), ['가']);
  let w = await win(app, '가');
  assert.equal(await quiz(w), 'true');
  assert.equal(await w.locator('.a').count(), 0, '답은 가림');
  await w.keyboard.press('Escape').catch(() => {});
  await closed(app);
  assert.equal(await bar(page).count(), 1, '창을 닫아도 상태 줄은 남는다');
  await bar(page).getByRole('button', { name: '이어서' }).click();
  w = await win(app, '가');
  await w.getByRole('button', { name: '답 보기' }).click();
  await w.getByRole('button', { name: '알았어' }).click();
  await eq(() => w.getByRole('button', { name: '알았어' }).getAttribute('aria-pressed'), 'true');
  await w.click('#reviewNext');
  w = await win(app, '나');
  await eq(() => current(page), ['나']);
  await barText(page, /오늘 복습 2\/3/);
  await w.getByRole('button', { name: '답 보기' }).click();
  await w.getByRole('button', { name: '헷갈려' }).click();
  await eq(() => w.getByRole('button', { name: '헷갈려' }).getAttribute('aria-pressed'), 'true');
  await w.click('#reviewNext');
  w = await win(app, '다');
  await w.click('#reviewNext');
  await closed(app);
  await barText(page, /본 지식 3개 · 알았어 1개/);
  await eq(() => current(page), []);
  await startText(page, '오늘 복습 1'); // 채점 안 한 `다`만 남는다
  await bar(page).getByRole('button', { name: '닫기' }).click();
  assert.equal(await bar(page).count(), 0);
}));

test('T93 24 끝내기: 창을 닫고 본 지식 수', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['가', [[5, 'q', 'know']]], ['나', [[4, 'q', 'know']]]]);
  await start(page).click();
  await win(app, '가');
  await bar(page).getByRole('button', { name: '끝내기' }).click();
  await closed(app);
  await barText(page, /본 지식 0개 · 알았어 0개/);
  await startText(page, '오늘 복습 2');
  assert.equal(calls(sb).length, 0, 'AI 호출 없음');
}));

test('T94 25 제목이 헷갈렸던 대상의 제목 줄', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(sb, page, [['제목', [[2, 't', 'unsure']]], ['답만', [[2, 'q', 'unsure']]]]);
  await start(page).click();
  let w = await win(app, '제목');
  await eq(() => w.locator('#titleRow span').first().innerText(), '제목이 헷갈렸어요');
  await w.locator('#titleRow').getByRole('button', { name: '알았어' }).click();
  await eq(() => w.locator('#titleRow').getByRole('button', { name: '알았어' }).getAttribute('aria-pressed'), 'true');
  await eq(async () => sql(sb.db, `select result from node_grades where node_id = '${ids.제목}' order by id desc limit 1`).out, 'know');
  await eq(() => node(page, '제목').locator('.mark').count(), 0, '지도 표시 갱신');
  await w.click('#reviewNext');
  w = await win(app, '답만');
  assert.equal(await w.locator('#titleRow').count(), 0);
  await w.click('#reviewNext');
  await barText(page, /본 지식 2개 · 알았어 1개/);
}));

test('T95 26 새 지식 점검', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['본것', [[0, 'q', 'know']]], ['새1'], ['새2']]);
  await startText(page, '새 지식 점검 2');
  await start(page).click();
  await barText(page, /새 지식 점검 1\/2/);
  let w = await win(app, '새1');
  assert.equal(await quiz(w), 'true');
  await w.click('#reviewNext');
  w = await win(app, '새2');
  await w.click('#reviewNext');
  await barText(page, /본 지식 2개 · 알았어 0개/);
}));

test('T96 23 대상·새 지식 0이면 비활성, 떠올리는 중 비활성', O, () => withApp(async ({ sb, page }) => {
  await seed(sb, page, [['가', [[0, 'q', 'know']]]]);
  await startText(page, '오늘 복습 0');
  assert.equal(await start(page).isDisabled(), true);
  await page.evaluate(() => window.api.save({ mode: 'new', targetId: null, title: '뿌리', question: 'q', answer: 'a', situation: '' })
    .then((id) => window.api.save({ mode: 'branch', targetId: id, title: '잎', question: 'q', answer: 'a', situation: '' })));
  await page.reload();
  await openMap(page);
  await startText(page, '새 지식 점검 2');
  assert.equal(await start(page).isDisabled(), false);
  await node(page, '뿌리').click({ button: 'right' });
  await page.click('#practiceStart');
  await eq(() => start(page).isDisabled(), true);
}));

test('T97 27 남은 대상은 풍선 없이 점검 켠 창, 대상 아닌 지식은 평소대로', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['가', [[5, 'q', 'know']]], ['나', [[4, 'q', 'know']]], ['밖', [[0, 'q', 'know']]]]);
  await start(page).click();
  await win(app, '가');
  for (const title of ['나', '가']) {
    await node(page, title).hover();
    await sleep(300);
    assert.equal(await page.locator('.tip:visible').count(), 0, `${title} 풍선 없음`);
  }
  await node(page, '밖').hover();
  await eq(() => page.locator('.tip:visible').count(), 1, '대상이 아닌 지식은 풍선');
  await node(page, '나').dblclick();
  let w = await win(app, '나');
  assert.equal(await quiz(w), 'true');
  await eq(() => w.locator('#reviewNext').count(), 0, '차례가 아니면 다음 없음');
  await node(page, '밖').dblclick();
  w = await win(app, '밖');
  assert.equal(await quiz(w), 'false');
  assert.equal(await w.locator('#reviewNext').count(), 0);
  await bar(page).getByRole('button', { name: '이어서' }).click();
  w = await win(app, '가');
  await eq(() => w.locator('#reviewNext').count(), 1);
}));

test('T98 27 삭제한 대상은 빼고 N을 줄인다', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['가', [[6, 'q', 'know']]], ['나', [[5, 'q', 'know']]], ['다', [[4, 'q', 'know']]]]);
  const remove = async (title) => {
    await node(page, title).click({ button: 'right' });
    await page.getByRole('menuitem', { name: '삭제' }).click();
    await page.locator('#delDlg').getByRole('button', { name: '삭제' }).click();
    await eq(() => node(page, title).count(), 0);
  };
  await start(page).click();
  await (await win(app, '가')).click('#reviewNext');
  await win(app, '나');
  await remove('가'); // 이미 넘긴 것
  await barText(page, /오늘 복습 1\/2/);
  await remove('나'); // 지금 차례
  await barText(page, /오늘 복습 1\/1/);
  await eq(() => current(page), ['다']);
  await bar(page).getByRole('button', { name: '이어서' }).click();
  const w = await win(app, '다');
  await eq(async () => (await w.locator('#reviewNext').innerText()).trim(), '다음 (1/1)');
  await remove('다');
  await page.locator('#reviewStart, #empty').first().waitFor();
}));

test('T99 27 떠올리기·지도 닫기로 종료, 선택 줄과 안 겹침', O, () => withApp(async ({ sb, app, page }) => {
  await seed(sb, page, [['가', [[5, 'q', 'know']]], ['나', [[4, 'q', 'know']]]]);
  await page.evaluate(async () => {
    const root = (await window.api.listMap()).nodes[0].id;
    await window.api.save({ mode: 'branch', targetId: root, title: '잎', question: 'q', answer: 'a', situation: '' });
  });
  await page.reload();
  await openMap(page);
  await start(page).click();
  await win(app, '가');
  await page.locator('#map').click({ position: { x: 20, y: 400 } });
  await page.keyboard.press('ControlOrMeta+a');
  await page.locator('#selBar').waitFor();
  const a = await page.locator('#selBar').boundingBox(), b = await bar(page).boundingBox();
  assert.ok(a.y + a.height <= b.y || b.y + b.height <= a.y, `겹침: ${JSON.stringify([a, b])}`);
  await page.keyboard.press('Escape');
  await page.click('#mapClose');
  await closed(app);
  await openMap(page);
  assert.equal(await bar(page).count(), 0, '지도를 닫으면 종료');
  await start(page).click();
  await win(app, '가');
  await node(page, '가').click({ button: 'right' });
  await page.click('#practiceStart');
  await eq(() => bar(page).count(), 0, '떠올리기를 시작하면 종료');
  await closed(app);
}));
