// 앱 실행·빈 지도·채팅·저장 제안 카드 (T1, T2, T4, T5, T11, T12, T20, T21, T22)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sandbox, setResponses, withApp, ask, saveCard, sql, until, sleep, calls, timeline, hasToday,
  nodes, node, card, saveBtn, Q1, A1, R1, TITLE1,
} from './helpers.mjs';

const O = { timeout: 120000 };

test('T1 빈 지도 안내와 예시 질문 버튼 3개, 클릭 시 입력창 채움 (후보 1, C1)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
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

test('T2 상황 라벨 제안값이 카드에 채워지고 고친 값이 노드 꼬리표가 된다 (후보 3, C3)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    assert.equal(await card(page).locator('.si').inputValue(), '봄, 실내');
    assert.match(await card(page).getByRole('button', { name: '붙일 곳' }).innerText(), /새 주제/);
    await card(page).locator('.si').fill('장마철');
    await saveCard(page);
    await node(page, TITLE1).waitFor();
    assert.equal((await node(page, TITLE1).locator('.tag').innerText()).trim(), '장마철');
  });
});

test('T4 앱 실행 시 창 제목 지식 지도, 지도 영역과 채팅 입력창이 보인다 (후보 14, C14)', O, async () => {
  const sb = sandbox();
  await withApp(sb, async (page) => {
    assert.equal(await page.title(), '지식 지도');
    assert.ok(await page.locator('#map').isVisible(), '지도 영역이 안 보인다');
    const q = page.locator('#q');
    assert.ok(await q.isVisible(), '채팅 입력창이 안 보인다');
    assert.equal(await q.getAttribute('placeholder'), '무엇이 궁금한가요?');
  });
});

test('T5 S1 전체: 빈 지도에서 노드 1개를 만들고 패널에서 문답을 본다 (후보 15, C15)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await page.locator('#empty').getByText('첫 질문을 해 보세요').waitFor();
    await ask(page, Q1);
    await page.locator('#log').getByText(A1).waitFor();
    assert.equal(await card(page).locator('.ti').inputValue(), TITLE1);
    assert.equal(await card(page).locator('.si').inputValue(), '봄, 실내');
    await saveCard(page);
    await until(async () => (await nodes(page).count()) === 1, '노드 1개');
    assert.match(await node(page, TITLE1).innerText(), /봄, 실내/);
    const tl = await timeline(page, TITLE1);
    assert.equal((await page.locator('#kpTitle').innerText()).trim(), TITLE1);
    assert.equal(tl.length, 1);
    assert.equal(tl[0].q, Q1);
    assert.equal(tl[0].a, A1);
    assert.ok(hasToday(tl[0].meta), `날짜 없음: ${tl[0].meta}`);
    assert.match(tl[0].meta, /봄, 실내/);
  });
});

test('T11 질문 보내기: 가짜 CLI의 답이 채팅 문답 목록에 1번 보인다 (후보 2, C2)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await page.locator('#log').getByText(A1).first().waitFor();
    assert.equal(await page.locator('#log').getByText(A1, { exact: true }).count(), 1);
  });
});

test('T12 저장 1회 클릭으로 노드 0→1, 제목·상황이 보인다 (후보 4, C4)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await page.locator('#q').waitFor();
    assert.equal(await nodes(page).count(), 0);
    await ask(page, Q1);
    await saveBtn(page).click();
    await until(async () => (await nodes(page).count()) === 1, '노드 1개');
    const t = await nodes(page).first().innerText();
    assert.match(t, new RegExp(TITLE1));
    assert.match(t, /봄, 실내/);
  });
});

test('T20 빈 입력·공백만 보내면 CLI 호출 0회, 문답 목록 변화 없음 (후보 21, C2)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await page.locator('#q').waitFor();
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

test('T21 저장 안 함: 카드 사라짐, 노드 0개, entries 0행, 답은 남음 (후보 23, C4)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await card(page).getByRole('button', { name: '저장 안 함', exact: true }).click();
    await card(page).waitFor({ state: 'detached' });
    await sleep(500);
    assert.equal(await nodes(page).count(), 0);
    assert.equal(sql(sb.db, 'select count(*) from entries').out, '0');
    assert.ok(await page.locator('#log').getByText(A1).first().isVisible(), '채팅의 답이 사라졌다');
  });
});

test('T22 저장 연타 2회: 노드 1개, entries 1행 (후보 24, C4)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await saveBtn(page).dblclick().catch(() => {});
    await sleep(1500);
    assert.equal(await nodes(page).count(), 1);
    assert.equal(sql(sb.db, 'select count(*) from entries').out, '1');
  });
});
