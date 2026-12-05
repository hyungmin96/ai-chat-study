// AI 호출 방식·CLI 출력 오류 (T18, T29, T30)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox, setResponses, withApp, ask, sql, calls, reply, errors, Q1, A1 } from './helpers.mjs';

const O = { timeout: 180000 };

test('T18 CLI 인자에 -p·--output-format stream-json, 환경에 ANTHROPIC_API_KEY 없음 (후보 12, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [reply(A1)]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await page.locator('#log').getByText(A1).first().waitFor();
  }, { ANTHROPIC_API_KEY: 'dummy' });
  const cs = calls(sb);
  assert.ok(cs.length >= 1, '가짜 CLI가 호출되지 않았다');
  for (const c of cs) {
    assert.ok(c.args.includes('-p'), `-p 없음: ${c.args}`);
    const i = c.args.indexOf('--output-format');
    assert.equal(c.args[i + 1], 'stream-json', `--output-format stream-json 없음: ${c.args}`);
    assert.equal(c.envKeys.includes('ANTHROPIC_API_KEY'), false);
  }
});

test('T29 JSON 아닌 CLI 출력: 채팅 오류 1줄, 저장 없음 (후보 33, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [{ raw: 'not json', exit: 0 }]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    assert.equal(await errors(page).count(), 1);
    assert.equal(await page.locator('#log .dropBtn').count(), 0);
  });
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '0');
});

test('T30 필드 누락(answer만): 채팅 오류 1줄, 저장 없음, entries 0행 (후보 34, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [{ raw: JSON.stringify({ type: 'result', is_error: false, result: '답만 있어요\n<<<META>>>\n{}' }) }]);
  await withApp(sb, async (page) => {
    await ask(page, '답만 주세요');
    assert.equal(await errors(page).count(), 1);
    assert.equal(await page.locator('#log .dropBtn').count(), 0);
  });
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '0');
});
