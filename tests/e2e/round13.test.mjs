// 개선 회차 13 (T32~T41). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep, useSonnet, keep } from './helpers.mjs';

const O = { timeout: 60000 };

async function withApp(fn) {
  const sb = sandbox();
  setResponses(sb, [{ raw: '', exit: 1 }]);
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
  const info = { situation: '실내', placement: { mode: 'new', targetId: null, title: `${answer} 제목` }, relatedIds: [], ...meta };
  setResponses(sb, [{ raw: JSON.stringify({ type: 'result', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify(info)}` }) }]);
}

/** 질문 보내기 → 답과 삭제 버튼이 뜨면(자동 저장까지 끝난 뒤다) 그 문답 칸을 돌려준다 */
async function ask(page, question, answer) {
  await page.fill('#q', question);
  await page.click('#send');
  const turn = page.locator('#log .turn', { hasText: answer });
  await turn.locator('.dropBtn').waitFor({ timeout: 15000 });
  await keep(page);
  return turn;
}

/** 앱의 저장 경로로 지식을 심고 화면을 다시 읽는다. [[제목, [[질문, 답], ...]], ...] → {제목: id} */
async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, qas] of items) {
      for (const [question, answer] of qas) {
        const mode = out[title] ? 'append' : 'new';
        out[title] = await window.api.save({ mode, targetId: out[title] || null, title, question, answer, situation: '실내' });
      }
    }
    return out;
  }, list);
  await page.reload();
  await page.locator('#q').waitFor();
  return ids;
}

const counts = (sb) => sql(sb.db, 'select (select count(*) from current_nodes), (select count(*) from entries)').out;
const prompt = (sb) => calls(sb).at(-1).args[1];

// ---- 항목 1: 점검용 문답 자동 저장 제외

test('T32 knowledge:false·덧붙임 제안이어도 질문마다 새 노드로 저장하고, 예전에 물은 것은 그대로', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]]]);
  const id = ids['몬스테라 물주기'];
  assert.equal(await page.locator('#autoSort').count(), 0);
  respond(sb, '문제입니다. 물은 언제 줄까요?', { knowledge: false, placement: { mode: 'append', targetId: id, title: '' }, relatedIds: [id] });
  await ask(page, '몬스테라 퀴즈 하나 내줘', '문제입니다');
  respond(sb, '정답이에요, 잘했어요.', { knowledge: false });
  await ask(page, '겉흙이 마르면요', '정답이에요');
  assert.equal(counts(sb), '3|3');
  assert.equal(sql(sb.db, `select count(*) from current_entries where node_id = '${id}'`).out, '1');
  assert.match(await page.locator('#log .old').first().innerText(), /예전에 물은 것[\s\S]*몬스테라 물주기/);
  assert.equal(await page.locator('#log .err').count(), 0);
}));

test('T33 답 아래 카드 저장·바꾸기·위치 글이 없고, knowledge:false 답도 질문 앞 10글자 제목으로 저장된다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '퀴즈 답입니다.', { knowledge: false, placement: { mode: 'new', targetId: null, title: '퀴즈 지식' } });
  const turn = await ask(page, '퀴즈 하나 내줘 지금 바로', '퀴즈 답입니다');
  for (const sel of ['.cardBtn', '.moveBtn', '.savedAt']) assert.equal(await turn.locator(sel).count(), 0, `${sel}가 남아 있다`);
  assert.equal(counts(sb), '1|1');
  assert.equal(sql(sb.db, 'select title, question from current_nodes n join entries e on e.node_id = n.id').out, '퀴즈 하나 내줘 지|퀴즈 하나 내줘 지금 바로');
}));

test('T35 knowledge가 true이거나 없어도 저장하고 저장 실패 문구가 없다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '참 표시 답.', { knowledge: true });
  const first = await ask(page, '첫 질문', '참 표시 답');
  respond(sb, '표시 없는 답.');
  const second = await ask(page, '둘째 질문', '표시 없는 답');
  assert.equal(counts(sb), '2|2');
  for (const turn of [first, second]) assert.equal(await turn.locator('.err').count(), 0);
}));

// ---- 항목 2: 하위 개념 branch 분류

test('T36 프롬프트의 기존 지식에 지식 줄과 문답 질문이 들어간다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [
    ['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '답A'], ['받침에 고인 물은 버려요?', '답B']]],
    ['김치 발효', [['김치는 왜 겨울에 천천히 익어요?', '답C']]],
  ]);
  respond(sb, '새 답.');
  await ask(page, '겨울 베란다에서는요?', '새 답');
  const p = prompt(sb);
  for (const [title, id] of Object.entries(ids)) assert.ok(p.includes(`${id}\t${title}`), `지식 줄 없음: ${title}`);
  for (const q of ['몬스테라 물은 얼마나 자주 줘요?', '받침에 고인 물은 버려요?', '김치는 왜 겨울에 천천히 익어요?']) assert.ok(p.includes(q), `질문 없음: ${q}`);
}));

test('T37 지식마다 최근 문답 질문 5개만 들어간다', O, () => withApp(async ({ sb, page }) => {
  const qs = (name, n) => Array.from({ length: n }, (_, i) => [`${name} 질문 ${i + 1}번`, `${name} 답 ${i + 1}`]);
  await seed(page, [['먼저 만든 지식', qs('먼저', 2)], ['문답 많은 지식', qs('많은', 7)]]);
  respond(sb, '새 답.');
  await ask(page, '하나 더', '새 답');
  const got = [...new Set(prompt(sb).match(/(먼저|많은) 질문 \d번/g))].sort();
  assert.deepEqual(got, [...[3, 4, 5, 6, 7].map((i) => `많은 질문 ${i}번`), '먼저 질문 1번', '먼저 질문 2번'].sort());
}));

test('T38 지식이 없으면 (없음)으로 묻고 답을 저장한다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '첫 답.');
  await ask(page, '첫 질문', '첫 답');
  assert.ok(prompt(sb).includes('(없음)'));
  assert.equal(counts(sb), '1|1');
}));

// ---- 항목 3: 지도 검색

// 생성 순서대로 왼쪽부터 놓인다. 첫 지식(김치)은 처음에 지도 가운데가 아니다.
const MAP = [
  ['김치 발효', [['김치는 왜 겨울에 천천히 익어요?', '낮은 온도에서 유산균이 느리게 자라요.']]],
  ['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 흠뻑 주세요.'], ['받침에 고인 것은요?', '바로 버려 뿌리 썩음을 막아요.']]],
  ['커피 쓴맛', [['커피는 왜 식으면 더 써요?', '온도가 낮으면 단맛이 덜 느껴져요.']]],
];
const TITLES = MAP.map(([t]) => t);
const node = (page, title) => page.locator('.react-flow__node', { hasText: title });

async function openMap(page) {
  await page.click('#mapToggle');
  await until(async () => (await page.locator('.react-flow__node:visible').count()) >= TITLES.length, '지도 노드가 보이지 않는다', 5000);
}

/** 제목 → hit(강조) | dim(흐림) | normal. 흐림은 노드 글상자까지의 불투명도 곱이 1보다 작은 것 */
const marks = async (page) => Object.fromEntries(await page.locator('.react-flow__node').evaluateAll((els) => els.map((el) => {
  let o = 1;
  for (let e = el.querySelector('.node'); e && !e.classList.contains('react-flow'); e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
  const hit = el.classList.contains('hit');
  return [el.querySelector('b').textContent, hit ? (o === 1 ? 'hit' : 'hit+dim') : o < 1 ? 'dim' : 'normal'];
})));

async function shows(page, hits, rest = 'dim') {
  const want = Object.fromEntries(TITLES.map((t) => [t, hits.includes(t) ? 'hit' : rest]));
  let got;
  await until(async () => isDeepStrictEqual(got = await marks(page), want), '', 3000).catch(() => {});
  assert.deepEqual(got, want);
}

/** 검색 상자를 열고(닫혀 있으면) 말을 넣어 Enter */
async function find(page, word) {
  if (!await page.locator('#searchDlg').count()) await page.click('#searchOpen');
  await page.fill('#mapSearch', word);
  await page.press('#mapSearch', 'Enter');
}
const closed = (page) => page.locator('#searchDlg').waitFor({ state: 'detached' });
const noMatch = (page) => page.getByText('맞는 지식이 없어요.', { exact: true }).waitFor();
const hitTitles = async (page) => (await page.locator('.react-flow__node.hit b').allInnerTexts()).sort();

test('T39 지도 검색 Enter: 제목·질문·답·덧붙인 문답의 말이 든 노드만 강조, 없는 말은 안내와 직전 강조 유지, 빈 검색은 원래대로', O, () => withApp(async ({ page }) => {
  await seed(page, MAP);
  await openMap(page);
  await shows(page, [], 'normal');
  for (const [word, title] of [['발효', '김치 발효'], ['식으면', '커피 쓴맛'], ['유산균', '김치 발효'], ['받침', '몬스테라 물주기'], ['뿌리 썩음', '몬스테라 물주기'], ['쓴맛', '커피 쓴맛']]) {
    await find(page, word);
    await closed(page);
    await shows(page, [title]);
  }
  await find(page, '바나나');
  await noMatch(page);
  assert.deepEqual(await hitTitles(page), ['커피 쓴맛'], '직전 강조가 바뀌었다');
  await find(page, '');
  await closed(page);
  await until(async () => (await page.locator('.react-flow__node:is(.hit,.miss)').count()) === 0, '', 3000).catch(() => {});
  assert.equal(await page.locator('.react-flow__node:is(.hit,.miss)').count(), 0, '빈 검색 뒤 검색 강조·흐림이 남았다');
}));

test('T40 지도 검색에서 Enter: 맞는 노드를 모두 강조하고 첫 결과를 가운데로 옮겨 지식 창을 연다', O, () => withApp(async ({ app, page }) => {
  await seed(page, [...MAP, ['김치 담그기', [['배추는 얼마나 절여요?', '여덟 시간쯤 절여요.']]]]);
  await openMap(page);
  const off = async () => {
    const [m, n] = [await page.locator('#map').boundingBox(), await node(page, '김치 발효').boundingBox()];
    return Math.max(Math.abs(n.x + n.width / 2 - m.x - m.width / 2), Math.abs(n.y + n.height / 2 - m.y - m.height / 2));
  };
  await page.click('#searchOpen');
  await page.fill('#mapSearch', '김치');
  assert.ok(await off() > 100, '시작부터 가운데면 검사가 안 된다');
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), page.press('#mapSearch', 'Enter')]);
  await kp.locator('#kpTitle').waitFor({ timeout: 5000 });
  assert.equal(await kp.locator('#kpTitle').innerText(), '김치 발효');
  await until(async () => (await off()) < 5, '첫 결과가 지도 가운데로 오지 않았다', 3000);
  await closed(page);
  assert.deepEqual(await hitTitles(page), ['김치 담그기', '김치 발효']);
  assert.equal(app.windows().length, 2);
}));

test('T41 지도 검색 결과 0건: 상자에 안내만 띄우고 흐리게·열기·옮기기를 하지 않는다', O, () => withApp(async ({ app, page }) => {
  await seed(page, MAP);
  await openMap(page);
  const view = () => page.locator('.react-flow__viewport').evaluate((el) => el.style.transform);
  const before = await view();
  await find(page, '어디에도 없는 말');
  await noMatch(page);
  await sleep(1000);
  await shows(page, [], 'normal');
  assert.equal(app.windows().length, 1);
  assert.equal(await view(), before);
  await page.press('#mapSearch', 'Escape');
  await closed(page);
  await shows(page, [], 'normal');
}));
