// 추가 전용 저장소·경계 입력 (T24, T25, T26, T27, T28, T31)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sandbox, setResponses, seed, withApp, launch, ask, saveCard, sql, until, sleep, timeline, newTopic, appendTo,
  nodes, card, errors, saveBtn, Q1, A1, R1, TITLE1, EXPL,
} from './helpers.mjs';

const O = { timeout: 300000 };

/** 카드가 떴으면 `저장`을 누른다(앱이 카드 단계에서 거부해도, 저장 때 거부해도 같은 결과를 본다) */
async function saveIfCard(page) {
  if (await saveBtn(page).count()) await saveBtn(page).click().catch(() => {});
}

test('T24 UPDATE 거부: sqlite3 update가 비0 종료, answer 그대로 (후보 27, C8)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1]);
  const r = sql(sb.db, "update entries set answer='x'");
  assert.notEqual(r.code, 0, 'update가 성공했다');
  assert.equal(sql(sb.db, 'select answer from entries').out, A1);
});

test('T25 같은 노드에 5번 저장(중간 재실행 1회): 노드 수 그대로, 문답 5개 시간순, 첫 문답 글자 그대로 (후보 28, C6·C7)', O, async () => {
  const sb = sandbox();
  const qs = [1, 2, 3, 4].map((i) => `덧붙임 질문 ${i}번째는 무엇인가요?`);
  const list = [R1, ...qs.map((q, i) => appendTo(q, TITLE1, `덧붙임 답 ${i + 1}`))];
  await seed(sb, list, [Q1, qs[0], qs[1]]);
  await withApp(sb, async (page) => {
    for (const q of qs.slice(2)) { await ask(page, q); await saveCard(page); }
    await sleep(500);
    assert.equal(await nodes(page).count(), 1);
    const tl = await timeline(page, TITLE1);
    assert.deepEqual(tl.map((e) => e.q), [Q1, ...qs]);
    assert.equal(tl[0].q, Q1);
    assert.equal(tl[0].a, A1);
  });
});

test('T26 없는 노드에 가지 제안 → 저장 거부: 오류 1줄, nodes·entries 행 수 그대로 (후보 29, C5)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1]);
  const q = '없는 노드에 가지를 붙이면?';
  setResponses(sb, [{ match: q, result: { answer: '답', situation: '실내', placement: { mode: 'branch', targetId: 'no-such-node-999', title: '유령 가지' }, relatedIds: [], explanation: EXPL } }]);
  const before = [sql(sb.db, 'select count(*) from nodes').out, sql(sb.db, 'select count(*) from entries').out];
  await withApp(sb, async (page) => {
    await ask(page, q);
    await saveIfCard(page);
    await until(async () => (await errors(page).count()) === 1, '오류 문구 1줄');
    assert.equal(await errors(page).count(), 1);
    assert.equal(await nodes(page).count(), 1);
    const tl = await timeline(page, TITLE1);
    assert.deepEqual(tl.map((e) => [e.q, e.a]), [[Q1, A1]]);
  });
  assert.deepEqual([sql(sb.db, 'select count(*) from nodes').out, sql(sb.db, 'select count(*) from entries').out], before);
});

test('T27 10,000자 답: 채팅·패널·DB 모두 길이 10000 (후보 30, C2·C6)', O, async () => {
  const sb = sandbox();
  const long = '가나다라마바사아자차'.repeat(1000);
  const q = '아주 긴 답을 주세요';
  setResponses(sb, [newTopic(q, '긴 답', long)]);
  await withApp(sb, async (page) => {
    await ask(page, q);
    const chatLen = await page.locator('#log .ai').evaluateAll((els, s) => els.map((e) => e.textContent.trim()).filter((t) => t.startsWith(s)).map((t) => t.length), long.slice(0, 20));
    assert.deepEqual(chatLen, [10000]);
    await saveCard(page);
    const tl = await timeline(page, '긴 답');
    assert.equal(tl[0].a.length, 10000);
  });
  assert.equal(sql(sb.db, 'select length(answer) from entries').out, '10000');
});

test('T28 노드 50개 DB: 5초 안에 노드 50개와 채팅 입력창 (후보 31, C13)', O, async () => {
  const sb = sandbox();
  const list = Array.from({ length: 50 }, (_, i) => newTopic(`주제 ${i + 1}번 질문입니다`, `주제 ${i + 1}`));
  await seed(sb, list);
  const t0 = Date.now();
  const { app, page } = await launch(sb);
  try {
    await until(async () => (await nodes(page).count()) === 50 && (await page.locator('#q').isVisible()), '노드 50개와 입력창', 5000);
    assert.ok(Date.now() - t0 <= 5000, `${Date.now() - t0}ms 걸림`);
  } finally { await app.close().catch(() => {}); }
});

test('T31 모르는 mode(replace) 제안: 기존 문답 그대로, entries 행 수 그대로, 오류 1줄 (후보 35, C8)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1]);
  const q = '기존 답을 바꿔 줘';
  setResponses(sb, [{ match: q, result: { answer: '바뀐 답', situation: '실내', placement: { mode: 'replace', targetId: { $node: TITLE1 }, title: TITLE1 }, relatedIds: [], explanation: EXPL } }]);
  await withApp(sb, async (page) => {
    await ask(page, q);
    await saveIfCard(page);
    await until(async () => (await errors(page).count()) === 1, '오류 문구 1줄');
    assert.equal(await errors(page).count(), 1);
    const tl = await timeline(page, TITLE1);
    assert.deepEqual(tl.map((e) => [e.q, e.a]), [[Q1, A1]]);
  });
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '1');
});
