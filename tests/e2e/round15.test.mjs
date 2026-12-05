// 개선 회차 15 (T63). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, sql, until, useSonnet } from './helpers.mjs';

const O = { timeout: 60000 };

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

async function reload(page) {
  await page.reload();
  await page.locator('#q').waitFor();
}

/** 앱의 저장 경로로 지식을 심고 화면을 다시 읽는다. [[제목, [[질문, 답], ...], 상위 제목?], ...] → {제목: id} */
async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, qas, parent] of items) {
      for (const [question, answer] of qas) {
        const mode = out[title] ? 'append' : parent ? 'branch' : 'new';
        const targetId = out[title] || out[parent] || null;
        out[title] = await window.api.save({ mode, targetId, title, question, answer, situation: '실내' });
      }
    }
    return out;
  }, list);
  await reload(page);
  return ids;
}
/** 문답 1개짜리 지식: 제목과 상위 제목 */
const k = (title, parent) => [title, [[`${title} 질문`, `${title} 답`]], parent];

const remove = (page, nodeId) => page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), nodeId);

/** read()가 want가 될 때까지 기다려 단언용 값을 돌려준다(안 되면 마지막 값) */
async function settle(read, want, ms = 3000) {
  let got;
  await until(async () => isDeepStrictEqual(got = await read(), want), '', ms).catch(() => {});
  return got;
}

/** 지금 지도의 {제목: 상위 제목 | null} */
const parents = (page, want) => settle(() => page.evaluate(async () => {
  const { nodes } = await window.api.listMap();
  return Object.fromEntries(nodes.map((n) => [n.title, nodes.find((p) => p.id === n.parentId)?.title ?? null]));
}), want);

const moved = (sb) => sql(sb.db, 'select count(*) from reparents').out;

// ---- 항목 1: 지식의 상위 바꾸기

test('T63 reparent(nodeId, parentId): 자기·자손·없는 지식·빠진 인자는 거절하고 아무것도 바꾸지 않는다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [k('뿌리'), k('가지', '뿌리'), k('잎', '가지'), k('남남'), k('지운 지식')]);
  await remove(page, ids['지운 지식']);
  const [a, b, c, d, gone] = ['뿌리', '가지', '잎', '남남', '지운 지식'].map((t) => ids[t]);
  const outcome = await page.evaluate(async ([a, b, c, gone]) => {
    // 자기 자신, 자손, 손자, 없는 상위, 없는 지식, 빠진 인자 둘, 빈 값, SQL 조각, 숫자, 지운 상위, 지운 지식
    const bad = [[b, b], [a, b], [a, c], [b, 'no-such'], ['no-such', a], [undefined, a], [b], [b, ''], [b, "x' or 1=1 --"], [b, 7], [b, gone], [gone, null]];
    const out = [];
    for (const [i, args] of bad.entries()) out.push(await window.api.reparent(...args).then(() => `받음: ${i}`, () => 'rejected'));
    return out;
  }, [a, b, c, gone]);
  assert.deepEqual(outcome, Array(12).fill('rejected'));
  assert.equal(moved(sb), '0');
  const same = { '뿌리': null, '가지': '뿌리', '잎': '가지', '남남': null };
  assert.deepEqual(await parents(page, same), same);

  // 올바른 호출은 받고 마지막 것이 유효하다
  await page.evaluate(async ([from, to]) => { await window.api.reparent(from, null); await window.api.reparent(from, to); }, [b, d]);
  const after = { ...same, '가지': '남남' };
  assert.deepEqual(await parents(page, after), after);
  assert.equal(moved(sb), '2');
}));
