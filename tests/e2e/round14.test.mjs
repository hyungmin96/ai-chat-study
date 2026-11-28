// 개선 회차 14 (T45~T59). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다(helpers.mjs의 launch는 낡아서 쓰지 않는다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep, useSonnet } from './helpers.mjs';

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

/** 질문 보내기 → 답(marker가 든 칸)과 카드 버튼이 뜨면(자동 저장까지 끝난 뒤다) 그 문답 칸을 돌려준다 */
async function ask(page, question, marker) {
  await page.fill('#q', question);
  await page.click('#send');
  const turn = page.locator('#log .turn', { hasText: marker });
  await turn.locator('.cardBtn').waitFor({ timeout: 15000 });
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

const node = (page, title) => page.locator('.react-flow__node').filter({ has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
const remove = (page, nodeId) => page.evaluate((id) => window.api.remove({ nodeId: id, chats: false, spread: false }), nodeId);

async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('.react-flow__node').first().waitFor();
}

/** 지도에서 노드를 눌러 지식 창을 연다 */
async function openKp(app, page, title) {
  await openMap(page);
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), node(page, title).dblclick()]);
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList li').first().waitFor();
  return kp;
}

/** 보이는 글 목록이 want가 될 때까지 기다려 단언용 값을 돌려준다(안 되면 마지막 값) */
async function texts(locator, want, ms = 3000) {
  let got;
  await until(async () => isDeepStrictEqual(got = (await locator.allInnerTexts()).map((t) => t.trim()), want), '', ms).catch(() => {});
  return got;
}
/** 그 지식을 복습 차례로 둔다: 다음에 여는 창은 답을 가린 점검 창이다 */
const review = (page, title) => page.evaluate(async (t) => {
  const n = (await window.api.listMap()).nodes.find((x) => x.title === t);
  await window.api.review({ ids: [n.id], step: '1/1' });
}, title);
/** 접힌 하위 지식 제목 줄을 모두 편다 */
async function expand(kp) {
  const folded = kp.locator('#kpList h2.sub button[aria-expanded=false]');
  while (await folded.count()) await folded.first().click();
}
const shown = (kp, sel) => kp.locator(`#kpList ${sel}:visible`);
const reveal = (kp) => kp.locator('#kpList').getByRole('button', { name: '답 보기', exact: true });
/** 지식 창에서 그 질문의 문답 칸 */
const entry = (kp, q) => kp.locator('#kpList li:has(> .q)').filter({ has: kp.locator(':scope > .q', { hasText: q }) });

// ---- 항목 1: 물결표 하나는 취소선이 아니다

const TILDE = ['기간은 2~5일 또는 2~7일', '- 온도 10~20도, 습도 40~60%', '', '| 계절 | 주기 |', '|---|---|', '| 봄~여름 | 7~10일 |'].join('\n');
const TILDE_SHOWN = ['2~5일 또는 2~7일', '10~20도, 습도 40~60%', '봄~여름', '7~10일'];

test('T45 물결표 하나는 채팅 답·지식 창·점검에서 글자 그대로 보이고 취소선이 없다', O, () => withApp(async ({ sb, app, page }) => {
  respond(sb, TILDE, { placement: { mode: 'new', targetId: null, title: '물주기 기간' } });
  const turn = await ask(page, '물은 며칠마다 줘요?', '기간은');
  const chat = await turn.locator('.ai').innerText();
  for (const part of TILDE_SHOWN) assert.ok(chat.includes(part), `채팅 답에 없음: ${part}\n${chat}`);
  assert.equal(await page.locator('#log .ai del').count(), 0);

  let kp = await openKp(app, page, '물주기 기간');
  const check = async (where) => {
    const text = await kp.locator('#kpList .a').innerText();
    for (const part of TILDE_SHOWN) assert.ok(text.includes(part), `${where}에 없음: ${part}\n${text}`);
    assert.equal(await kp.locator('#kpList del').count(), 0, where);
  };
  await check('지식 창');
  await kp.close();
  await review(page, '물주기 기간');
  kp = await openKp(app, page, '물주기 기간');
  await reveal(kp).click();
  await check('점검');
}));

test('T46 물결표 두 개는 채팅 답과 지식 창에서 취소선이다', O, () => withApp(async ({ sb, app, page }) => {
  respond(sb, '보관은 ~~사흘~~ 닷새예요.', { placement: { mode: 'new', targetId: null, title: '보관 기간' } });
  await ask(page, '며칠 보관해요?', '보관은');
  assert.deepEqual(await page.locator('#log .ai del').allInnerTexts(), ['사흘']);
  const kp = await openKp(app, page, '보관 기간');
  assert.deepEqual(await kp.locator('#kpList del').allInnerTexts(), ['사흘']);
}));

// ---- 항목 2: 상위 지식을 알려 형제 가지로 분류

const SIBLING = '같은 개념의 조건·시점만 다르면 그 지식의 상위를 targetId로 branch(형제), 상위가 없으면 그 지식 아래 branch';

/** 질문 하나를 보내(저장하지 않음) CLI가 받은 프롬프트를 돌려준다 */
async function promptFor(sb, page, answer) {
  respond(sb, answer, { knowledge: false });
  await ask(page, `${answer} 질문`, answer);
  return calls(sb).at(-1).args[1];
}

test('T47 프롬프트의 기존 지식 줄에 상위 id(없으면 없음)가 붙고 형제 가지 규칙이 들어간다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['부모 지식', [['부모 질문', '답A']]], ['자식 지식', [['자식 질문', '답B']], '부모 지식']]);
  const p = await promptFor(sb, page, '새 답.');
  const lines = p.split('\n');
  assert.ok(lines.includes(`${ids['부모 지식']}\t부모 지식\t상위:없음`), '부모 줄이 없다');
  assert.ok(lines.includes(`${ids['자식 지식']}\t자식 지식\t상위:${ids['부모 지식']}`), '자식 줄이 없다');
  assert.ok(p.includes('id<TAB>제목<TAB>상위:'), '설명 줄이 새 형식이 아니다');
  assert.ok(p.includes(SIBLING), '형제 가지 규칙이 없다');
}));

test('T48 상위는 바로 위 지식이고, 상위를 지우면 올라간 자리로 바뀐다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [
    ['조부 지식', [['조부 질문', '답A']]],
    ['부모 지식', [['부모 질문', '답B']], '조부 지식'],
    ['자식 지식', [['자식 질문', '답C']], '부모 지식'],
  ]);
  const [g, p, c] = ['조부 지식', '부모 지식', '자식 지식'].map((t) => ids[t]);
  const line = (text, id) => text.split('\n').find((l) => l.startsWith(`${id}\t`));
  const first = await promptFor(sb, page, '첫 답.');
  assert.equal(line(first, p), `${p}\t부모 지식\t상위:${g}`);
  assert.equal(line(first, c), `${c}\t자식 지식\t상위:${p}`);
  await remove(page, p);
  assert.equal(line(await promptFor(sb, page, '둘째 답.'), c), `${c}\t자식 지식\t상위:${g}`);
  await remove(page, g);
  assert.equal(line(await promptFor(sb, page, '셋째 답.'), c), `${c}\t자식 지식\t상위:없음`);
}));

// ---- 항목 3: 지식 창 '하위 가지 포함'

// 만든 순서(자식 하나 → 자식 둘 → 손자)와 깊이 우선 순서(자식 하나 → 손자 → 자식 둘)가 다르다
const TREE = [
  ['뿌리 지식', [['뿌리 질문1', '뿌리 답1'], ['뿌리 질문2', '뿌리 답2']]],
  ['자식 하나', [['하나 질문1', '하나 답1'], ['하나 질문2', '하나 답2']], '뿌리 지식'],
  ['자식 둘', [['둘 질문', '둘 답']], '뿌리 지식'],
  ['손자 지식', [['손자 질문', '손자 답']], '자식 하나'],
  ['남남 지식', [['남남 질문', '남남 답']]],
];
const OWN_Q = ['뿌리 질문1', '뿌리 질문2'];
const TREE_ORDER = [...OWN_Q, '자식 하나', '하나 질문1', '하나 질문2', '손자 지식', '손자 질문', '자식 둘', '둘 질문'];
const TREE_A = ['뿌리 답1', '뿌리 답2', '하나 답1', '하나 답2', '손자 답', '둘 답'];

test('T49 하위 가지 포함: 자기 문답 뒤에 자손 문답을 깊이 우선으로 제목 머리와 함께 보이고 끄면 원래대로', O, () => withApp(async ({ sb, app, page }) => {
  await seed(page, TREE);
  const kp = await openKp(app, page, '뿌리 지식');
  const toggle = kp.locator('#kpTree');
  assert.equal((await toggle.innerText()).trim(), '하위 가지 포함');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await texts(shown(kp, '.q'), OWN_Q), OWN_Q);
  assert.equal(await kp.locator('#kpList .tools').count(), 1);

  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await texts(kp.locator('#kpList h2.sub, #kpList .q'), TREE_ORDER), TREE_ORDER);
  assert.deepEqual(await texts(shown(kp, 'h2.sub'), ['자식 하나', '손자 지식', '자식 둘']), ['자식 하나', '손자 지식', '자식 둘']);
  assert.deepEqual(await texts(shown(kp, '.a'), TREE_A), TREE_A);
  // 복사·이동·분리는 자기 지식의 덧붙인 문답에만(자손의 덧붙인 문답 '하나 질문2'에는 없다)
  assert.equal(await kp.locator('#kpList .tools').count(), 1);
  assert.equal(await entry(kp, '뿌리 질문2').locator('.tools').count(), 1);

  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await texts(shown(kp, '.q'), OWN_Q), OWN_Q);
  assert.equal(await kp.locator('#kpList h2.sub').count(), 0);
  assert.equal(calls(sb).length, 0);
}));

test('T50 점검 창에서는 편 자손 답까지 숨고 답 보기로 하나씩 펼친다', O, () => withApp(async ({ app, page }) => {
  await seed(page, TREE);
  await review(page, '뿌리 지식');
  const kp = await openKp(app, page, '뿌리 지식');
  await expand(kp);
  assert.deepEqual(await texts(shown(kp, '.a'), []), []);
  assert.equal(await reveal(kp).count(), 6);
  await entry(kp, '손자 질문').getByRole('button', { name: '답 보기', exact: true }).click();
  assert.deepEqual(await texts(shown(kp, '.a'), ['손자 답']), ['손자 답']);
  assert.equal(await reveal(kp).count(), 5);
}));

test('T51 하위 가지가 없거나 지워졌으면 자기 문답만 보인다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, TREE);
  await remove(page, ids['손자 지식']);
  await remove(page, ids['자식 하나']);
  await remove(page, ids['자식 둘']);
  await page.reload();
  await page.locator('#q').waitFor();
  const kp = await openKp(app, page, '뿌리 지식');
  await sleep(500);
  assert.deepEqual(await texts(shown(kp, '.q'), OWN_Q), OWN_Q);
  assert.equal(await kp.locator('#kpList h2.sub').count(), 0);
}));

// ---- 항목 4: 점검에서 알았어·헷갈려

const STUDY = [
  ['점검 지식', [['첫째 질문', '첫째 답'], ['둘째 질문', '둘째 답']]],
  ['다른 지식', [['다른 질문', '다른 답']]],
];

/** 지도에서 약점 표시가 붙은 노드 제목이 want가 될 때까지 기다려 돌려준다 */
const weak = (page, want) => texts(page.locator('.react-flow__node.weak b'), want);
/** 그 문답 meta의 '헷갈림' 표시 여부가 want가 될 때까지 기다려 돌려준다 */
async function flagged(kp, q, want) {
  let got;
  await until(async () => (got = (await entry(kp, q).locator('.meta').innerText()).includes('헷갈림')) === want, '', 3000).catch(() => {});
  return got;
}
/** 점검 창에서 그 문답의 답을 펼치고(이미 펼쳤으면 그대로) 알았어(.know)·헷갈려(.unsure)를 누른다 */
async function judge(kp, q, cls) {
  const hidden = entry(kp, q).getByRole('button', { name: '답 보기', exact: true });
  if (await hidden.count()) await hidden.click();
  await entry(kp, q).locator(`.${cls}`).click();
}

test('T52 헷갈려를 누르면 노드와 문답에 표시되고 다시 켜도 남으며 알았어를 누르면 사라진다(AI 호출 없음)', O, async () => {
  const sb = sandbox();
  await withApp(async ({ app, page }) => {
    await seed(page, STUDY);
    await review(page, '점검 지식');
    const kp = await openKp(app, page, '점검 지식');
    assert.equal(await kp.locator('.know, .unsure').count(), 0, '답을 펼치기 전에는 버튼이 없다');
    await entry(kp, '둘째 질문').getByRole('button', { name: '답 보기', exact: true }).click();
    assert.equal(await kp.locator('.know:visible, .unsure:visible').count(), 2);
    assert.equal((await entry(kp, '둘째 질문').locator('.know').innerText()).trim(), '알았어');
    assert.equal((await entry(kp, '둘째 질문').locator('.unsure').innerText()).trim(), '헷갈려');
    assert.deepEqual(await weak(page, []), []);
    await entry(kp, '둘째 질문').locator('.unsure').click();
    assert.equal(await flagged(kp, '둘째 질문', true), true);
    assert.equal(await flagged(kp, '첫째 질문', false), false);
    assert.deepEqual(await weak(page, ['점검 지식']), ['점검 지식']);
  }, sb);
  await withApp(async ({ app, page }) => {
    await openMap(page);
    assert.deepEqual(await weak(page, ['점검 지식']), ['점검 지식']);
    await review(page, '점검 지식');
    const kp = await openKp(app, page, '점검 지식');
    assert.equal(await flagged(kp, '둘째 질문', true), true);
    await judge(kp, '둘째 질문', 'know');
    assert.equal(await flagged(kp, '둘째 질문', false), false);
    assert.deepEqual(await weak(page, []), []);
  }, sb);
  assert.equal(calls(sb).length, 0);
});

const KNOWN_TABLES = ['nodes', 'entries', 'moves', 'reparents', 'merges', 'deletions', 'looks', 'links', 'group_parents', 'node_grades', 'edits'];

test('T53 마지막 결과만 쓰고, 기록은 추가 전용 표에 쌓이며, 표시는 옮긴 문답을 따라간다', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, STUDY);
  await review(page, '점검 지식');
  const kp = await openKp(app, page, '점검 지식');
  await judge(kp, '첫째 질문', 'unsure');
  assert.equal(await flagged(kp, '첫째 질문', true), true);
  await judge(kp, '둘째 질문', 'unsure');
  assert.equal(await flagged(kp, '둘째 질문', true), true);
  await judge(kp, '첫째 질문', 'know');
  assert.equal(await flagged(kp, '첫째 질문', false), false);
  assert.deepEqual(await weak(page, ['점검 지식']), ['점검 지식'], '헷갈리는 문답이 하나 남았다');
  await judge(kp, '둘째 질문', 'know');
  assert.deepEqual(await weak(page, []), []);
  await judge(kp, '둘째 질문', 'unsure');
  assert.deepEqual(await weak(page, ['점검 지식']), ['점검 지식']);

  const added = sql(sb.db, `select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not in (${KNOWN_TABLES.map((t) => `'${t}'`)})`).out.split('\n').filter(Boolean);
  assert.equal(added.length, 1, `새 표가 하나가 아니다: ${added}`);
  const [table] = added;
  const rows = () => sql(sb.db, `select count(*) from "${table}"`).out;
  assert.equal(rows(), '5');
  const col = sql(sb.db, `select name from pragma_table_info('${table}') limit 1`).out;
  assert.notEqual(sql(sb.db, `update "${table}" set "${col}" = "${col}"`).code, 0, '고치기가 막혀야 한다');
  assert.notEqual(sql(sb.db, `delete from "${table}"`).code, 0, '지우기가 막혀야 한다');
  assert.equal(rows(), '5');

  // 헷갈리는 덧붙임 문답을 다른 지식으로 옮기면 표시도 옮겨 간다
  await page.evaluate(async ({ from, to }) => {
    const [, second] = await window.api.getTimeline(from);
    await window.api.transfer({ nodeId: from, entryId: second.id, to, copy: false });
  }, { from: ids['점검 지식'], to: ids['다른 지식'] });
  await page.reload();
  await page.locator('#q').waitFor();
  await openMap(page);
  assert.deepEqual(await weak(page, ['다른 지식']), ['다른 지식']);
}));

/** 지식의 문답 번호(순서대로)에 점검 결과를 남긴다 */
const grade = (page, nodeId, i, result) => page.evaluate(async ([id, n, r]) => {
  const list = await window.api.getTimeline(id);
  await window.api.grade(list[n].id, r);
}, [nodeId, i, result]);

test('T54 점검 결과가 있는 지식과 채팅도 지워지고 남은 지식의 표시는 그대로다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, STUDY);
  respond(sb, '채팅 답.', { placement: { mode: 'new', targetId: null, title: '채팅 지식' } });
  await ask(page, '채팅 질문', '채팅 답');
  const chatNode = sql(sb.db, "select id from current_nodes where title = '채팅 지식'").out;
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

test('T56 하위 가지 포함에서 누른 결과는 그 자손 노드에만 표시되고 지도 검색 강조와 함께 남는다', O, () => withApp(async ({ app, page }) => {
  await seed(page, TREE);
  await review(page, '뿌리 지식');
  const kp = await openKp(app, page, '뿌리 지식');
  await expand(kp);
  await judge(kp, '손자 질문', 'unsure');
  assert.equal(await flagged(kp, '손자 질문', true), true);
  assert.equal(await flagged(kp, '뿌리 질문1', false), false);
  assert.deepEqual(await weak(page, ['손자 지식']), ['손자 지식']);
  await page.click('#searchOpen');
  await page.fill('#mapSearch', '손자');
  await page.press('#mapSearch', 'Enter');
  assert.deepEqual(await texts(page.locator('.react-flow__node.hit b'), ['손자 지식']), ['손자 지식']);
  assert.deepEqual(await weak(page, ['손자 지식']), ['손자 지식']);
  await page.click('#searchOpen');
  await page.fill('#mapSearch', '남남');
  await page.press('#mapSearch', 'Enter');
  assert.deepEqual(await texts(page.locator('.react-flow__node.hit b'), ['남남 지식']), ['남남 지식']);
  assert.deepEqual(await weak(page, ['손자 지식']), ['손자 지식']);
}));

// ---- 항목 5: 저장 위치 글

/** 지도 가운데에서 노드가 벗어난 거리(px) */
async function off(page, title) {
  const [m, n] = [await page.locator('#map').boundingBox(), await node(page, title).boundingBox()];
  return Math.max(Math.abs(n.x + n.width / 2 - m.x - m.width / 2), Math.abs(n.y + n.height / 2 - m.y - m.height / 2));
}

/** 저장 위치 글을 누르고 열린 지식 창의 제목을 돌려준다 */
async function follow(app, turn) {
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), turn.locator('.savedAt').click()]);
  await kp.locator('#kpTitle').waitFor({ timeout: 5000 });
  return kp.locator('#kpTitle').innerText();
}

const BASE = [['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]], ['커피 쓴맛', [['커피는 왜 써요?', '카페인 때문이에요.']]]];

test('T57 새 가지로 자동 저장되면 위치 글이 보이고 누르면 지도를 열어 새 지식으로 간다', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, BASE);
  respond(sb, '겨울에는 드물게 주세요.', { placement: { mode: 'branch', targetId: ids['몬스테라 물주기'], title: '겨울 물주기' } });
  const turn = await ask(page, '겨울에는요?', '겨울에는 드물게');
  assert.deepEqual(await texts(turn.locator('.savedAt'), ['「몬스테라 물주기」 아래 새 가지']), ['「몬스테라 물주기」 아래 새 가지']);
  assert.equal(await page.locator('#map').count(), 0);
  assert.equal(await follow(app, turn), '겨울 물주기');
  assert.equal(await page.locator('#map').isVisible(), true);
  await until(async () => (await off(page, '겨울 물주기')) < 5, '저장한 지식이 지도 가운데로 오지 않았다', 3000);
}));

test('T58 덧붙임·새 주제도 위치 글이 맞고, 카드로 저장하면 고른 위치가 보인다', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, BASE);
  const appendMeta = { placement: { mode: 'append', targetId: ids['몬스테라 물주기'], title: '' } };
  const at = async (turn, want) => assert.deepEqual(await texts(turn.locator('.savedAt'), [want]), [want]);

  respond(sb, '자동 덧붙임 답.', appendMeta);
  const auto = await ask(page, '받침 물은요?', '자동 덧붙임 답');
  await at(auto, '「몬스테라 물주기」에 덧붙임');
  respond(sb, '자동 새 주제 답.', { placement: { mode: 'new', targetId: null, title: '김치 발효' } });
  await at(await ask(page, '김치는요?', '자동 새 주제 답'), '새 주제');

  respond(sb, '카드 덧붙임 답.', { ...appendMeta, knowledge: false });
  const card = await ask(page, '퀴즈 하나', '카드 덧붙임 답');
  assert.equal(await card.locator('.savedAt').count(), 0);
  await card.locator('.cardBtn').click();
  await card.locator('.card').getByRole('button', { name: '저장', exact: true }).click();
  await at(card, '「몬스테라 물주기」에 덧붙임');

  // 제안(덧붙임)과 다른 곳을 고르면 고른 곳이 보인다
  respond(sb, '카드 변경 답.', { ...appendMeta, knowledge: false, placement: { ...appendMeta.placement, title: '따로 둘 지식' } });
  const changed = await ask(page, '퀴즈 둘', '카드 변경 답');
  await changed.locator('.cardBtn').click();
  await changed.getByRole('button', { name: '붙일 곳' }).click();
  await changed.getByRole('option', { name: '새 주제', exact: true }).click();
  await changed.locator('.card').getByRole('button', { name: '저장', exact: true }).click();
  await at(changed, '새 주제');

  await openMap(page);
  assert.equal(await follow(app, auto), '몬스테라 물주기');
  await until(async () => (await off(page, '몬스테라 물주기')) < 5, '덧붙인 지식이 지도 가운데로 오지 않았다', 3000);
}));

test('T59 저장되지 않았거나 저장한 지식을 지우면 위치 글이 없다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '퀴즈 답.', { knowledge: false });
  const quiz = await ask(page, '퀴즈 내줘', '퀴즈 답');
  await page.click('#autoSort');
  respond(sb, '수동 모드 답.');
  const manual = await ask(page, '수동 질문', '수동 모드 답');
  await page.click('#autoSort');
  respond(sb, '지울 답.', { placement: { mode: 'new', targetId: null, title: '지울 지식' } });
  const gone = await ask(page, '지울 질문', '지울 답');
  assert.deepEqual(await texts(gone.locator('.savedAt'), ['새 주제']), ['새 주제']);
  assert.equal(await quiz.locator('.savedAt').count(), 0);
  assert.equal(await manual.locator('.savedAt').count(), 0);

  await openMap(page);
  await node(page, '지울 지식').click({ button: 'right' });
  await page.locator('#nodeMenu').getByRole('menuitem', { name: '삭제', exact: true }).click();
  await page.locator('#delDlg').getByRole('button', { name: '삭제', exact: true }).click();
  await gone.locator('.cardBtn[aria-label="카드로 저장"]').waitFor();
  assert.equal(await gone.locator('.savedAt').count(), 0);
}));
