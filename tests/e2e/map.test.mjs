// 영속·예전에 물은 것·확대이동 (T6, T15, T16, T19)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox, setResponses, seed, withApp, ask, sql, until, viewport, openMap, reply, nodes, node } from './helpers.mjs';

const O = { timeout: 180000 };

test('T6 S2 전체: 예전에 물은 것 카드가 보이고 답은 새 지식으로 저장된다 (후보 16, C16)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
    const ids = await seed(page, [['몬스테라 물주기', '몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]);
    setResponses(sb, [reply('겨울에는 드물게 주세요.', { relatedIds: [ids['몬스테라 물주기']] })]);
    await ask(page, '겨울 몬스테라 물주기는요?');
    const old = page.locator('#log .old');
    assert.match(await old.innerText(), /예전에 물은 것[\s\S]*몬스테라 물주기/);
    await openMap(page);
    await until(async () => (await nodes(page).count()) === 2, '노드 2개');
  });
});

test('T15 질문 2번 → 재실행해도 노드 2개·entries 2행 그대로 (후보 7, C7)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply('첫 답입니다.')]);
  await withApp(sb, async (page) => {
    await ask(page, '첫 번째 질문입니다');
    setResponses(sb, [reply('둘째 답입니다.')]);
    await ask(page, '두 번째 질문입니다');
  });
  await withApp(sb, async (page) => {
    await openMap(page);
    await until(async () => (await nodes(page).count()) === 2, '노드 2개');
    for (const t of ['첫 번째 질문입니', '두 번째 질문입니']) assert.equal(await node(page, t).count(), 1, `${t} 노드 없음`);
  });
  assert.equal(sql(sb.db, 'select question || ":" || answer from entries order by rowid').out, '첫 번째 질문입니다:첫 답입니다.\n두 번째 질문입니다:둘째 답입니다.');
});

test('T16 예전에 물은 것 카드 클릭 시 그 노드 선택·지식 창 제목 (후보 9, C9)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page, app) => {
    const ids = await seed(page, [['몬스테라 물주기', '몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]);
    setResponses(sb, [reply('겨울에는 드물게 주세요.', { relatedIds: [ids['몬스테라 물주기']] })]);
    await ask(page, '겨울 몬스테라 물주기는요?');
    const old = page.locator('#log .old');
    assert.match(await old.innerText(), /예전에 물은 것[\s\S]*몬스테라 물주기/);
    const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), old.click()]);
    await kp.locator('#kpTitle').waitFor();
    assert.equal((await kp.locator('#kpTitle').innerText()).trim(), '몬스테라 물주기');
    await until(async () => (await page.locator('.react-flow__node.selected', { hasText: '몬스테라 물주기' }).count()) === 1, '노드 선택');
  });
});

test('T19 노드 3개 지도: 휠로 배율, 빈 곳 끌기로 이동이 바뀐다 (후보 13, C13)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
    await seed(page, ['가', '나', '다'].map((t) => [`${t} 지식`, `${t} 질문`, `${t} 답`]));
    await openMap(page);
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
