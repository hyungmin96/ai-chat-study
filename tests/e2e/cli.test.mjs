// AI 호출 방식·CLI 출력 오류 (T18, T23, T29, T30)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sandbox, setResponses, seed, withApp, ask, sql, until, sleep, calls,
  node, card, errors, Q1, Q2, A1, R1, R2, TITLE1, TITLE2, EXPL,
} from './helpers.mjs';

const O = { timeout: 180000 };

test('T18 CLI 인자에 -p·--output-format json, 환경에 ANTHROPIC_API_KEY 없음 (후보 12, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [R1]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await page.locator('#log').getByText(A1).first().waitFor();
  }, { ANTHROPIC_API_KEY: 'dummy' });
  const cs = calls(sb);
  assert.ok(cs.length >= 1, '가짜 CLI가 호출되지 않았다');
  for (const c of cs) {
    assert.ok(c.args.includes('-p'), `-p 없음: ${c.args}`);
    const i = c.args.indexOf('--output-format');
    assert.ok((i >= 0 && c.args[i + 1] === 'json') || c.args.includes('--output-format=json'), `--output-format json 없음: ${c.args}`);
    assert.equal(c.envKeys.includes('ANTHROPIC_API_KEY'), false);
  }
});

test('T23 비교 설명 실패: 차이점과 이유 영역에 오류 1줄, 좌우 두 지식은 보임 (후보 26, C11)', O, async () => {
  const sb = sandbox();
  await seed(sb, [R1, R2]);
  setResponses(sb, [{ raw: '', exit: 1, stderr: 'boom' }]);
  await withApp(sb, async (page) => {
    await node(page, TITLE1).click({ modifiers: ['Shift'] });
    await node(page, TITLE2).click({ modifiers: ['Shift'] });
    await page.click('#cmpBtn');
    const diff = page.locator('#cmpDiff.err');
    await diff.waitFor({ state: 'visible', timeout: 15000 });
    const t = (await diff.innerText()).trim();
    assert.ok(t.length > 0 && !t.includes('\n'), `오류 문구가 1줄이 아니다: ${t}`);
    assert.notEqual(t, EXPL);
    const cols = await page.locator('#cmpCols .col').evaluateAll((cs) => cs.map((c) => c.textContent));
    assert.equal(cols.length, 2);
    assert.ok(cols.some((c) => c.includes(TITLE1)) && cols.some((c) => c.includes(TITLE2)));
  });
});

test('T29 JSON 아닌 CLI 출력: 채팅 오류 1줄, 저장 제안 카드 없음 (후보 33, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [{ raw: 'not json', exit: 0 }]);
  await withApp(sb, async (page) => {
    await ask(page, Q1);
    await sleep(500);
    assert.equal(await errors(page).count(), 1);
    assert.equal(await card(page).count(), 0);
  });
});

test('T30 필드 누락(answer만): 채팅 오류 1줄, 카드 없음, entries 0행 (후보 34, C12)', O, async () => {
  const sb = sandbox();
  setResponses(sb, [{ result: { answer: '답만 있어요' } }]);
  await withApp(sb, async (page) => {
    await ask(page, Q2);
    await sleep(500);
    assert.equal(await errors(page).count(), 1);
    assert.equal(await card(page).count(), 0);
  });
  assert.equal(sql(sb.db, 'select count(*) from entries').out, '0');
});
