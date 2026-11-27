// 개선 회차 13 (T32~T44). 앱은 임시 APP_DB와 임시 --user-data-dir로만 연다(helpers.mjs의 launch는 낡아서 쓰지 않는다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, calls, sql, until, sleep } from './helpers.mjs';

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

/** 질문 보내기 → 답과 카드 버튼이 뜨면(자동 저장까지 끝난 뒤다) 그 문답 칸을 돌려준다 */
async function ask(page, question, answer) {
  await page.fill('#q', question);
  await page.click('#send');
  const turn = page.locator('#log .turn', { hasText: answer });
  await turn.locator('.cardBtn').waitFor({ timeout: 15000 });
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

test('T32 knowledge:false면 자동 분류가 켜져 있어도 저장하지 않고 카드 버튼은 활성, 예전에 물은 것은 그대로', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '겉흙이 마르면 주세요.']]]]);
  const id = ids['몬스테라 물주기'];
  assert.equal(await page.getAttribute('#autoSort', 'aria-checked'), 'true');
  respond(sb, '문제입니다. 물은 언제 줄까요?', { knowledge: false, placement: { mode: 'append', targetId: id, title: '' }, relatedIds: [id] });
  const first = await ask(page, '몬스테라 퀴즈 하나 내줘', '문제입니다');
  respond(sb, '정답이에요, 잘했어요.', { knowledge: false });
  const second = await ask(page, '겉흙이 마르면요', '정답이에요');
  await sleep(500);
  assert.equal(counts(sb), '1|1');
  for (const turn of [first, second]) {
    const btn = turn.locator('.cardBtn');
    assert.equal(await btn.isEnabled(), true);
    assert.equal(await btn.getAttribute('aria-label'), '카드로 저장');
  }
  assert.match(await page.locator('#log .old').first().innerText(), /예전에 물은 것[\s\S]*몬스테라 물주기/);
  assert.equal(await page.locator('#log .err').count(), 0);
}));

test('T33 knowledge:false 답은 카드로 저장 버튼으로 한 번 저장할 수 있다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '퀴즈 답입니다.', { knowledge: false, placement: { mode: 'new', targetId: null, title: '퀴즈 지식' } });
  const turn = await ask(page, '퀴즈 하나 내줘', '퀴즈 답입니다');
  assert.equal(counts(sb), '0|0');
  await turn.locator('.cardBtn').click();
  await turn.locator('.card').getByRole('button', { name: '저장', exact: true }).click();
  await turn.locator('.cardBtn[aria-label="저장됨"]:disabled').waitFor();
  assert.equal(counts(sb), '1|1');
  assert.equal(sql(sb.db, 'select title, question from current_nodes n join entries e on e.node_id = n.id').out, '퀴즈 지식|퀴즈 하나 내줘');
}));

test('T34 프롬프트에 knowledge 필드와 false 조건 지시가 있다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '안녕하세요.');
  await ask(page, '안녕', '안녕하세요');
  assert.ok(prompt(sb).includes('"knowledge"'), '출력 JSON 형식에 "knowledge"가 없다');
  assert.ok(prompt(sb).includes('퀴즈 요청·채점·답 제출·잡담이면 false'), 'false 조건 지시가 없다');
}));

test('T35 knowledge가 true이거나 없으면 지금처럼 자동 저장한다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '참 표시 답.', { knowledge: true });
  const first = await ask(page, '첫 질문', '참 표시 답');
  respond(sb, '표시 없는 답.');
  const second = await ask(page, '둘째 질문', '표시 없는 답');
  assert.equal(counts(sb), '2|2');
  for (const turn of [first, second]) assert.equal(await turn.locator('.cardBtn[aria-label="저장됨"]:disabled').count(), 1);
}));

// ---- 항목 2: 하위 개념 branch 분류

const RULE = '기존 지식의 하위 개념이거나 조건·시점이 다른 상황이면 branch(새 제목), 같은 질문의 보충·재질문만 append';

test('T36 프롬프트의 기존 지식에 문답 질문이 들어가고 새 mode 규칙으로 바뀐다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [
    ['몬스테라 물주기', [['몬스테라 물은 얼마나 자주 줘요?', '답A'], ['받침에 고인 물은 버려요?', '답B']]],
    ['김치 발효', [['김치는 왜 겨울에 천천히 익어요?', '답C']]],
  ]);
  respond(sb, '새 답.');
  await ask(page, '겨울 베란다에서는요?', '새 답');
  const p = prompt(sb);
  for (const [title, id] of Object.entries(ids)) assert.ok(p.includes(`${id}\t${title}`), `지식 줄 없음: ${title}`);
  for (const q of ['몬스테라 물은 얼마나 자주 줘요?', '받침에 고인 물은 버려요?', '김치는 왜 겨울에 천천히 익어요?']) assert.ok(p.includes(q), `질문 없음: ${q}`);
  assert.ok(p.includes(RULE), '새 규칙 문장이 없다');
  assert.ok(!p.includes('같은 주제의 추가 문답이면 append'), '예전 규칙이 남아 있다');
}));

test('T37 지식마다 최근 문답 질문 5개만 들어간다', O, () => withApp(async ({ sb, page }) => {
  const qs = (name, n) => Array.from({ length: n }, (_, i) => [`${name} 질문 ${i + 1}번`, `${name} 답 ${i + 1}`]);
  await seed(page, [['먼저 만든 지식', qs('먼저', 2)], ['문답 많은 지식', qs('많은', 7)]]);
  respond(sb, '새 답.');
  await ask(page, '하나 더', '새 답');
  const got = [...new Set(prompt(sb).match(/(먼저|많은) 질문 \d번/g))].sort();
  assert.deepEqual(got, [...[3, 4, 5, 6, 7].map((i) => `많은 질문 ${i}번`), '먼저 질문 1번', '먼저 질문 2번'].sort());
}));

test('T38 지식이 없으면 (없음)과 새 규칙으로 묻고 답을 저장한다', O, () => withApp(async ({ sb, page }) => {
  respond(sb, '첫 답.');
  await ask(page, '첫 질문', '첫 답');
  assert.ok(prompt(sb).includes('(없음)'));
  assert.ok(prompt(sb).includes(RULE), '새 규칙 문장이 없다');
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
const noMatch = (page) => page.getByText('제목에 맞는 지식이 없어요.').waitFor();
const hitTitles = async (page) => (await page.locator('.react-flow__node.hit b').allInnerTexts()).sort();

test('T39 지도 검색: 제목에 든 노드만 강조, 본문의 말은 찾지 않고, 빈 검색은 원래대로', O, () => withApp(async ({ page }) => {
  await seed(page, MAP);
  await openMap(page);
  await shows(page, [], 'normal');
  for (const [word, title] of [['발효', '김치 발효'], ['몬스테라', '몬스테라 물주기'], ['쓴맛', '커피 쓴맛']]) {
    await find(page, word);
    await closed(page);
    await shows(page, [title]);
  }
  for (const word of ['식으면', '유산균', '받침', '뿌리 썩음']) { // 질문·답·덧붙인 문답에만 있는 말
    await find(page, word);
    await noMatch(page);
    assert.deepEqual(await hitTitles(page), ['커피 쓴맛'], `직전 강조가 바뀌었다: ${word}`);
  }
  await find(page, '');
  await closed(page);
  await shows(page, [], 'normal');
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

test('T42 search(text): 제목이 맞는 지식 id만, 특수문자는 글자 그대로, 본문의 말·빈 값·잘못된 값·지운 지식은 빈 목록', O, () => withApp(async ({ page }) => {
  const ids = await seed(page, [...MAP, ['실내 습도 50%', [['습도는 얼마가 좋아요?', '50% 이상이 좋아요.']]]]);
  const search = (text) => page.evaluate((t) => window.api.search(t), text);
  assert.deepEqual(await search('몬스테라'), [ids['몬스테라 물주기']]); // 제목·질문 둘 다 맞아도 한 번
  assert.deepEqual(await search('%'), [ids['실내 습도 50%']]);
  assert.deepEqual(await search('유산균'), []); // 답에만 있는 말
  for (const bad of ['_', "' or 1=1 --", '', '   ', undefined, 7, 'x'.repeat(100000)]) assert.deepEqual(await search(bad), [], `입력: ${String(bad).slice(0, 20)}`);
  assert.deepEqual(await search('커피'), [ids['커피 쓴맛']]);
  await page.evaluate((nodeId) => window.api.remove({ nodeId, chats: false, spread: false }), ids['커피 쓴맛']);
  assert.deepEqual(await search('커피'), []);
}));

// ---- 항목 4: 지식 창 점검 토글

const QUIZ = [['점검할 지식', [['첫째 질문', '첫째 답'], ['둘째 질문', '둘째 답'], ['셋째 질문', '셋째 답']]]];

/** 지도에서 노드를 눌러 지식 창을 연다 */
async function openKp(app, page, title) {
  await page.click('#mapToggle');
  const [kp] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), node(page, title).click()]);
  kp.setDefaultTimeout(5000);
  await kp.locator('#kpList > li').first().waitFor();
  return kp;
}
const shown = async (kp, cls) => (await kp.locator(`#kpList .${cls}:visible`).allInnerTexts()).map((t) => t.trim());
const reveal = (kp) => kp.locator('#kpList').getByRole('button', { name: '답 보기', exact: true });

test('T43 점검 토글: 답을 숨기고 문답별 답 보기로 그 답만 펼치며, 끄면 모두 펼친다(AI 호출 없음)', O, () => withApp(async ({ sb, app, page }) => {
  await seed(page, QUIZ);
  const kp = await openKp(app, page, '점검할 지식');
  const toggle = kp.locator('#kpQuiz');
  assert.equal((await toggle.innerText()).trim(), '점검');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await shown(kp, 'a'), ['첫째 답', '둘째 답', '셋째 답']);
  assert.equal(await reveal(kp).count(), 0);

  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await shown(kp, 'a'), []);
  assert.deepEqual(await shown(kp, 'q'), ['첫째 질문', '둘째 질문', '셋째 질문']);
  assert.equal(await reveal(kp).count(), 3);

  const li = kp.locator('#kpList > li');
  await li.nth(1).getByRole('button', { name: '답 보기', exact: true }).click();
  assert.deepEqual(await shown(kp, 'a'), ['둘째 답']);
  for (const i of [0, 2]) assert.equal(await li.nth(i).getByRole('button', { name: '답 보기', exact: true }).isVisible(), true);

  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await shown(kp, 'a'), ['첫째 답', '둘째 답', '셋째 답']);
  assert.equal(await reveal(kp).count(), 0);
  assert.equal(calls(sb).length, 0);
}));

test('T44 점검 토글: 선으로 비친 문답도 숨기고, 다시 켜면 펼쳤던 답도 다시 숨는다', O, () => withApp(async ({ app, page }) => {
  const ids = await seed(page, [...QUIZ, ['이어 준 지식', [['비친 질문', '비친 답']]]]);
  await page.evaluate(([source, target]) => window.api.link({ source, target, sourceHandle: 'r', targetHandle: 'l' }),
    [ids['이어 준 지식'], ids['점검할 지식']]);
  await page.reload();
  await page.locator('#q').waitFor();
  const kp = await openKp(app, page, '점검할 지식');
  const toggle = kp.locator('#kpQuiz');
  await toggle.click();
  assert.deepEqual(await shown(kp, 'a'), []);
  assert.equal(await reveal(kp).count(), 4);
  await reveal(kp).last().click();
  assert.deepEqual(await shown(kp, 'a'), ['비친 답']);
  await toggle.click();
  await toggle.click();
  assert.deepEqual(await shown(kp, 'a'), []);
  assert.equal(await reveal(kp).count(), 4);
}));
