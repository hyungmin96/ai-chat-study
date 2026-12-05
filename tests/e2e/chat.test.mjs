// 앱 실행·빈 지도·채팅·자동 저장 (T1, T4, T5, T11, T12, T20)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox, setResponses, withApp, ask, sleep, calls, until, openMap, reply, nodes, node, Q1, A1 } from './helpers.mjs';

const O = { timeout: 120000 };

test('T1 빈 지도 안내와 예시 질문 버튼 3개, 클릭 시 입력창 채움 (후보 1, C1)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
    await openMap(page);
    const empty = page.locator('#empty');
    await empty.waitFor({ state: 'visible' });
    assert.match(await empty.innerText(), /첫 질문을 해 보세요/);
    const map = await page.locator('#map').boundingBox();
    const box = await empty.getByText('첫 질문을 해 보세요').boundingBox();
    const dx = Math.abs(box.x + box.width / 2 - (map.x + map.width / 2));
    assert.ok(dx < map.width * 0.1, `안내 문구가 지도 가운데가 아니다(가로 차이 ${dx}px)`);
    const ex = page.locator('#examples button');
    assert.equal(await ex.count(), 3);
    const text = (await ex.first().innerText()).trim();
    await ex.first().click();
    assert.equal(await page.inputValue('#q'), text);
  });
});

test('T4 앱 실행 시 창 제목 map, 채팅 입력창이 보이고 지도는 열기 버튼으로 보인다 (후보 14, C14)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
    assert.equal(await page.title(), 'map');
    const q = page.locator('#q');
    assert.ok(await q.isVisible(), '채팅 입력창이 안 보인다');
    assert.equal(await q.getAttribute('placeholder'), '무엇이 궁금한가요?');
    assert.equal(await page.locator('#map').count(), 0);
    await openMap(page);
    assert.ok(await page.locator('#map').isVisible(), '지도 영역이 안 보인다');
  });
});

test('T5 S1 전체: 빈 지도에서 질문하면 노드 1개가 생기고 패널에서 답을 본다 (후보 15, C15)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply(A1)]);
  await withApp(sb, async (page) => {
    await openMap(page);
    await page.locator('#empty').getByText('첫 질문을 해 보세요').waitFor();
    await ask(page, Q1);
    await page.locator('#log').getByText(A1).waitFor();
    await until(async () => (await nodes(page).count()) === 1, '노드 1개');
    await node(page, Q1.slice(0, 10)).dblclick();
    const panel = page.locator('aside.panel');
    await panel.locator('.tl li').first().waitFor();
    const text = await panel.innerText();
    assert.ok(text.includes(A1), '패널에 답이 없다');
  });
});

test('T11 질문 보내기: 가짜 CLI의 답이 채팅 문답 목록에 1번 보인다 (후보 2, C2)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply(A1)]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    assert.equal(await page.locator('#log').getByText(A1, { exact: true }).count(), 1);
  });
});

test('T12 질문 1번으로 노드 0→1, 제목은 질문 앞 10글자 (후보 4, C4)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply(A1)]);
  await withApp(sb, async (page) => {
    await openMap(page);
    assert.equal(await nodes(page).count(), 0);
    await ask(page, Q1);
    await until(async () => (await nodes(page).count()) === 1, '노드 1개');
    assert.match(await nodes(page).first().innerText(), new RegExp(Q1.slice(0, 10)));
  });
});

test('T20 빈 입력·공백만 보내면 CLI 호출 0회, 문답 목록 변화 없음 (후보 21, C2)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply(A1)]);
  await withApp(sb, async (page) => {
    const before = await page.locator('#log').innerText();
    await page.fill('#q', '');
    await page.click('#send', { force: true });
    await page.fill('#q', '   ');
    await page.click('#send', { force: true });
    await page.press('#q', 'Enter');
    await sleep(1500);
    assert.equal(calls(sb).length, 0);
    assert.equal(await page.locator('#log').innerText(), before);
  });
});
