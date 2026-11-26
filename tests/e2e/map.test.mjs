// 지도·가지·타임라인·영속·예전에 물은 것·비교·확대이동 (T3, T6, T13, T14, T15, T16, T17, T19)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sandbox, setResponses, seed, withApp, ask, saveCard, sql, until, timeline, hasToday, viewport, newTopic,
  nodes, node, edges, card, Q1, Q2, Q3, A1, A2, A3, R1, R2, R3, TITLE1, TITLE2, EXPL,
} from './helpers.mjs';

const O = { timeout: 180000 };

async function pickBoth(page) {
  await node(page, TITLE1).click({ modifiers: ['Shift'] });
  await node(page, TITLE2).click({ modifiers: ['Shift'] });
}

async function compareCols(page) {
  await page.locator('#cmp').waitFor({ state: 'visible' });
  return page.locator('#cmpCols .col').evaluateAll((cols) => cols.map((c) => c.textContent));
}

test('T3 노드 1개 선택 시 비교 비활성, 2개면 활성, 비교 화면 좌우에 제목·문답·상황 (후보 10, C10)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2]);
  await withApp(sb, async (page) => {
    await node(page, TITLE1).click({ modifiers: ['Shift'] });
    assert.equal(await page.locator('#cmpBtn').isDisabled(), true);
    await node(page, TITLE2).click({ modifiers: ['Shift'] });
    assert.equal(await page.locator('#cmpBtn').isEnabled(), true);
    await page.click('#cmpBtn');
    const cols = await compareCols(page);
    assert.equal(cols.length, 2);
    const a = cols.find((t) => t.includes(Q1));
    const b = cols.find((t) => t.includes(Q2));
    assert.ok(a && b && a !== b, '좌우에 두 지식이 따로 있지 않다');
    for (const s of [TITLE1, A1, '봄, 실내']) assert.ok(a.includes(s), `왼쪽/오른쪽에 ${s} 없음`);
    for (const s of [TITLE2, A2, '겨울, 베란다']) assert.ok(b.includes(s), `왼쪽/오른쪽에 ${s} 없음`);
  });
});

test('T6 S2 전체: 예전에 물은 것 카드 → 새 가지 저장 → 비교 설명 (후보 16, C16)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2], [Q1]);
  await withApp(sb, async (page) => {
    await ask(page, Q2);
    const old = page.locator('#log .old');
    assert.match(await old.innerText(), /예전에 물은 것/);
    assert.match(await old.innerText(), new RegExp(TITLE1));
    assert.match(await card(page).getByRole('button', { name: '붙일 곳' }).innerText(), new RegExp(`${TITLE1} 아래 새 가지`));
    await saveCard(page);
    await until(async () => (await nodes(page).count()) === 2, '노드 2개');
    assert.equal(await edges(page).count(), 1);
    await pickBoth(page);
    await page.click('#cmpBtn');
    const cols = await compareCols(page);
    assert.equal(cols.length, 2);
    assert.ok(cols.some((t) => t.includes(TITLE1)) && cols.some((t) => t.includes(TITLE2)), '두 지식이 좌우에 없다');
    await until(async () => (await page.locator('#cmpDiff').innerText()).trim() === EXPL, '차이점과 이유 문구');
  });
});

test('T13 branch 제안 저장 시 노드 2개와 잇는 선 1개 (후보 5, C5)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2], [Q1]);
  await withApp(sb, async (page) => {
    await ask(page, Q2);
    await saveCard(page);
    await until(async () => (await nodes(page).count()) === 2, '노드 2개');
    assert.equal(await edges(page).count(), 1);
  });
});

test('T14 덧붙임 저장: 노드 수 그대로, 패널 문답 2개 시간순과 날짜·상황 (후보 6, C6)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R3], [Q1]);
  await withApp(sb, async (page) => {
    await ask(page, Q3);
    await saveCard(page);
    await page.waitForTimeout(500);
    assert.equal(await nodes(page).count(), 1);
    const tl = await timeline(page, TITLE1);
    assert.equal(tl.length, 2);
    assert.equal(tl[0].q, Q1);
    assert.equal(tl[0].a, A1);
    assert.equal(tl[1].q, Q3);
    assert.equal(tl[1].a, A3);
    for (const e of tl) assert.ok(hasToday(e.meta), `날짜 없음: ${e.meta}`);
    assert.match(tl[0].meta, /봄, 실내/);
    assert.match(tl[1].meta, /실내/);
  });
});

test('T15 저장 2회 → 재실행해도 노드·문답 그대로, entries 2행 (후보 7, C7)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2]);
  await withApp(sb, async (page) => {
    await node(page, TITLE2).waitFor();
    assert.equal(await nodes(page).count(), 2);
    assert.equal(await edges(page).count(), 1);
    const t1 = await timeline(page, TITLE1);
    assert.deepEqual([t1.length, t1[0].q, t1[0].a], [1, Q1, A1]);
    await page.click('#kpClose');
    const t2 = await timeline(page, TITLE2);
    assert.deepEqual([t2.length, t2[0].q, t2[0].a], [1, Q2, A2]);
  });
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '2');
});

test('T16 예전에 물은 것 카드 클릭 시 그 노드 선택·지식 패널 제목 (후보 9, C9)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2], [Q1]);
  await withApp(sb, async (page) => {
    await ask(page, Q2);
    const old = page.locator('#log .old');
    assert.match(await old.innerText(), new RegExp(TITLE1));
    await old.click();
    await page.locator('#kp').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.react-flow__node.selected', { hasText: TITLE1 }).count(), 1);
    assert.equal((await page.locator('#kpTitle').innerText()).trim(), TITLE1);
  });
});

test('T17 비교 화면 차이점과 이유 영역에 가짜 CLI 설명 그대로 (후보 11, C11)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2]);
  await withApp(sb, async (page) => {
    await pickBoth(page);
    await page.click('#cmpBtn');
    await page.locator('#cmp').getByText('차이점과 이유').waitFor();
    await until(async () => (await page.locator('#cmpDiff').innerText()).trim() === EXPL, '차이점과 이유 문구');
    assert.equal((await page.locator('#cmpDiff').innerText()).trim(), EXPL);
  });
});

test('T19 노드 3개 지도: 휠로 배율, 빈 곳 끌기로 이동이 바뀐다 (후보 13, C13)', O, async () => {
  const sb = sandbox();
  const R4 = newTopic('고무나무는 햇빛을 얼마나 봐야 해요?', '고무나무 햇빛');
  await seed(sb, [R1, R2, R4]);
  await withApp(sb, async (page) => {
    await until(async () => (await nodes(page).count()) === 3, '노드 3개');
    const pane = await page.locator('.react-flow__pane').boundingBox();
    const px = pane.x + 15;
    const py = pane.y + 15;
    const v0 = await viewport(page);
    await page.mouse.move(px, py);
    await page.mouse.wheel(0, -400);
    const v1 = await until(async () => { const v = await viewport(page); return v.scale !== v0.scale && v; }, '휠 후 배율 변화');
    await page.mouse.move(px, py);
    await page.mouse.down();
    await page.mouse.move(px + 120, py + 80, { steps: 8 });
    await page.mouse.up();
    const v2 = await until(async () => { const v = await viewport(page); return (v.x !== v1.x || v.y !== v1.y) && v; }, '끌기 후 이동 변화');
    assert.notEqual(v1.scale, v0.scale);
    assert.ok(v2.x !== v1.x || v2.y !== v1.y);
  });
});
