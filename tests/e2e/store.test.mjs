// 추가 전용 저장소·경계 입력 (T24, T27, T28)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox, setResponses, seed, withApp, launch, ask, sql, until, reply, openMap, nodes } from './helpers.mjs';

const O = { timeout: 300000 };

test('T24 UPDATE 거부: sqlite3 update가 비0 종료, answer 그대로 (후보 27, C8)', O, async () => {
  const sb = sandbox();
  await withApp(sb, (page) => seed(page, [['물주기', '물은 언제?', '겉흙이 마르면.']]));
  const r = sql(sb.db, "update entries set answer='x'");
  assert.notEqual(r.code, 0, 'update가 성공했다');
  assert.equal(sql(sb.db, 'select answer from entries').out, '겉흙이 마르면.');
});

test('T27 10,000자 답: 채팅과 DB 모두 길이 10000 (후보 30, C2·C6)', O, async () => {
  const sb = sandbox();
  const long = '가나다라마바사아자차'.repeat(1000);
  setResponses(sb, [reply(long)]);
  await withApp(sb, async (page) => {
    await ask(page, '아주 긴 답을 주세요');
    const chatLen = await page.locator('#log .ai').evaluateAll((els) => els.map((e) => e.textContent.trim().length));
    assert.deepEqual(chatLen, [10000]);
  });
  assert.equal(sql(sb.db, 'select length(answer) from entries').out, '10000');
});

test('T28 노드 50개 DB: 5초 안에 노드 50개와 채팅 입력창 (후보 31, C13)', O, async () => {
  const sb = sandbox();
  await withApp(sb, (page) => seed(page, Array.from({ length: 50 }, (_, i) => [`주제 ${i + 1}`, `주제 ${i + 1}번 질문입니다`, `주제 ${i + 1} 답`])));
  const t0 = Date.now();
  const { app, page } = await launch(sb);
  try {
    await openMap(page);
    await until(async () => (await nodes(page).count()) === 50 && (await page.locator('#q').isVisible()), '노드 50개와 입력창', 5000);
    assert.ok(Date.now() - t0 <= 5000, `${Date.now() - t0}ms 걸림`);
  } finally { await app.close().catch(() => {}); }
});
