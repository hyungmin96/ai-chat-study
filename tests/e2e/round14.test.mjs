// 개선 회차 14 (T45·T46·T54·T55·T58). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, sql, until, sleep, useSonnet, keep } from './helpers.mjs';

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

/** 지금 앱이 받는 CLI 출력: 답 본문 + <<<META>>> + JSON. 다음 호출의 응답을 이것 하나로 바꾼다 */
function respond(sb, answer, meta = {}) {
  const info = { situation: '실내', placement: { mode: 'new', targetId: null, title: '새 지식' }, relatedIds: [], ...meta };
  setResponses(sb, [{ raw: JSON.stringify({ type: 'result', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify(info)}` }) }]);
}

/** 질문 보내기 → 답(marker가 든 칸)과 삭제 버튼이 뜨면(자동 저장까지 끝난 뒤다) 그 문답 칸을 돌려준다 */
async function ask(page, question, marker) {
  await page.fill('#q', question);
  await page.click('#send');
  const turn = page.locator('#log .turn', { hasText: marker });
  await turn.locator('.dropBtn').waitFor({ timeout: 15000 });
  await keep(page);
  return turn;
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
  await page.reload();
  await page.locator('#q').waitFor();
  return ids;
}
const remove = (page, nodeId) => page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), nodeId);

async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
}

/** 보이는 글 목록이 want가 될 때까지 기다려 단언용 값을 돌려준다(안 되면 마지막 값) */
async function texts(locator, want, ms = 3000) {
  let got;
  await until(async () => isDeepStrictEqual(got = (await locator.allInnerTexts()).map((t) => t.trim()), want), '', ms).catch(() => {});
  return got;
}

// ---- 항목 1: 물결표 하나는 취소선이 아니다

const TILDE = ['기간은 2~5일 또는 2~7일', '- 온도 10~20도, 습도 40~60%', '', '| 계절 | 주기 |', '|---|---|', '| 봄~여름 | 7~10일 |'].join('\n');
const TILDE_SHOWN = ['2~5일 또는 2~7일', '10~20도, 습도 40~60%', '봄~여름', '7~10일'];

test('T45 물결표 하나는 채팅 답에서 글자 그대로 보이고 취소선이 없다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, TILDE, { placement: { mode: 'new', targetId: null, title: '물주기 기간' } });
  const turn = await ask(page, '물은 며칠마다 줘요?', '기간은');
  const chat = await turn.locator('.ai').innerText();
  for (const part of TILDE_SHOWN) assert.ok(chat.includes(part), `채팅 답에 없음: ${part}\n${chat}`);
  assert.equal(await page.locator('#log .ai del').count(), 0);
}));

test('T46 물결표 두 개는 채팅 답에서 취소선이다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '보관은 ~~사흘~~ 닷새예요.', { placement: { mode: 'new', targetId: null, title: '보관 기간' } });
  await ask(page, '며칠 보관해요?', '보관은');
  assert.deepEqual(await page.locator('#log .ai del').allInnerTexts(), ['사흘']);
}));

// ---- 항목 4: 점검에서 알았어·헷갈려

const STUDY = [
  ['점검 지식', [['첫째 질문', '첫째 답'], ['둘째 질문', '둘째 답']]],
  ['다른 지식', [['다른 질문', '다른 답']]],
];

/** 지도에서 약점 표시가 붙은 노드 제목이 want가 될 때까지 기다려 돌려준다 */
const weak = (page, want) => texts(page.locator('.react-flow__node.weak b'), want);
/** 지식의 문답 번호(순서대로)에 점검 결과를 남긴다 */
const grade = (page, nodeId, i, result) => page.evaluate(async ([id, n, r]) => {
  const list = await window.api.getTimeline(id);
  await window.api.grade(list[n].id, r);
}, [nodeId, i, result]);

test('T54 점검 결과가 있는 지식과 채팅도 지워지고 남은 지식의 표시는 그대로다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, STUDY);
  respond(sb, '채팅 답.', { placement: { mode: 'new', targetId: null, title: '채팅 지식' } });
  await ask(page, '채팅 질문', '채팅 답');
  const chatNode = sql(sb.db, "select id from current_nodes where title = '채팅 질문'").out;
  await grade(page, ids['점검 지식'], 0, 'unsure');
  await grade(page, ids['점검 지식'], 1, 'know');
  await grade(page, ids['다른 지식'], 0, 'unsure');
  await grade(page, chatNode, 0, 'unsure');

  await remove(page, ids['점검 지식']);
  await page.evaluate(async () => { const [c] = await window.api.listChats(); await window.api.removeChat(c.id); });
  assert.equal(sql(sb.db, 'select title from current_nodes').out, '다른 지식');
  assert.equal(sql(sb.db, 'select question from entries').out, '다른 질문');
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
  assert.deepEqual(await weak(page, ['다른 지식']), ['다른 지식']);
}));

test('T55 grade(entryId, result): 없는 문답·잘못된 값·빠진 인자는 거절하고 아무것도 표시하지 않는다', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, STUDY);
  const outcome = await page.evaluate(async (id) => {
    const [first] = await window.api.getTimeline(id);
    const bad = [[999999, 'unsure'], ['abc', 'unsure'], [undefined, 'unsure'], [first.id, 'maybe'], [first.id, undefined], [first.id, 7], [first.id, "unsure' or 1=1 --"]];
    const out = [];
    for (const args of bad) out.push(await window.api.grade(...args).then(() => `받음: ${args}`, () => 'rejected'));
    return out;
  }, ids['점검 지식']);
  assert.deepEqual(outcome, Array(7).fill('rejected'));
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
  await sleep(300);
  assert.equal(await page.locator('.react-flow__node.weak').count(), 0);
  // 올바른 호출은 받아서 표시한다
  await grade(page, ids['점검 지식'], 0, 'unsure');
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
  assert.deepEqual(await weak(page, ['점검 지식']), ['점검 지식']);
}));

// ---- 항목 5: 저장 위치 글

const BASE = [['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]], ['커피 쓴맛', [['커피는 왜 써요?', '카페인 때문이에요.']]]];

test('T58 덧붙임·새 가지 제안도 새 최상위 노드로 저장되고 답 아래 위치 글·카드·바꾸기 버튼이 없다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, BASE);
  respond(sb, '자동 덧붙임 답.', { placement: { mode: 'append', targetId: ids['몬스테라 물주기'], title: '' } });
  const added = await ask(page, '받침 물은요?', '자동 덧붙임 답');
  respond(sb, '새 가지 답.', { placement: { mode: 'branch', targetId: ids['커피 쓴맛'], title: '식은 커피' } });
  const branched = await ask(page, '식은 커피는요?', '새 가지 답');
  for (const turn of [added, branched]) {
    for (const sel of ['.savedAt', '.cardBtn', '.moveBtn']) assert.equal(await turn.locator(sel).count(), 0, `${sel}가 남아 있다`);
  }
  assert.equal(sql(sb.db, "select title || ':' || coalesce(parent_id, '없음') from current_nodes order by ord").out,
    ['몬스테라 물주기:없음', '커피 쓴맛:없음', '받침 물은요?:없음', '식은 커피는요?:없음'].join('\n'));
  assert.equal(sql(sb.db, `select count(*) from current_entries where node_id in ('${ids['몬스테라 물주기']}', '${ids['커피 쓴맛']}')`).out, '2');
}));
