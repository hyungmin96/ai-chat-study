import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { _electron } from 'playwright';
import { ROOT, sandbox, setResponses, calls, until, sleep, useSonnet, keep } from './helpers.mjs';

const O = { timeout: 180000 };
const SLOW = path.join(ROOT, 'tests/fixtures/fake-claude-slow.mjs');
const MODEL = 'Xenova/multilingual-e5-small';
const CACHE = path.join(os.tmpdir(), 'ai-chat-study-e5');
const SLOW_MARK = '느림표지';
const LOADING = '연관관계 추천 검색중..';
const SWITCH = '노드 생성 시 연관 추천';

function model() {
  if (fs.existsSync(path.join(CACHE, MODEL, 'onnx/model_quantized.onnx'))) return;
  const code = `import { pipeline, env } from '@huggingface/transformers'; env.cacheDir = ${JSON.stringify(CACHE)}; await pipeline('feature-extraction', '${MODEL}', { dtype: 'q8' });`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, stdio: 'ignore', timeout: 600000 });
  assert.equal(r.status, 0, `임베딩 모델을 ${CACHE}에 받지 못했다`);
}

async function withApp(fn) {
  model();
  const sb = sandbox();
  fs.symlinkSync(CACHE, path.join(sb.dir, 'models'));
  setResponses(sb, [{ raw: '', exit: 1 }]);
  const env = { ...process.env, APP_DB: sb.db, CLAUDE_BIN: SLOW, FAKE_CLI_DIR: sb.cli, APP_PROFILE_DIR: path.join(sb.dir, 'profile') };
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${path.join(sb.dir, 'user')}`], cwd: ROOT, env, timeout: 30000 });
  try {
    const userData = await app.evaluate(({ app }) => app.getPath('userData'));
    assert.ok(userData.includes(path.basename(sb.dir)), `임시 userData가 아니다: ${userData}`);
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await page.locator('#q').waitFor();
    await useSonnet(page);
    await fn({ sb, app, page });
  } finally {
    await app.close().catch(() => {});
  }
}

const seed = (page, list) => page.evaluate(async (items) => {
  const out = {};
  for (const [title, answer] of items) out[title] = await window.api.save({ mode: 'new', targetId: null, title, question: title, answer, situation: '실내' });
  return out;
}, list);
const link = (page, a, b) => page.evaluate(([source, target]) => window.api.link({ source, target, sourceHandle: 'r', targetHandle: 'l' }), [a, b]);
const listMap = (page) => page.evaluate(() => window.api.listMap());

async function openMap(page) {
  await page.evaluate(() => localStorage.setItem('normalZoom', '10'));
  await page.reload();
  await page.locator('#q').waitFor();
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('#map').waitFor();
  await sleep(500);
}

const nodeOf = (page, id) => page.locator(`.react-flow__node[data-id="${id}"]`);
const recBtn = (page) => page.locator('#mapbar').getByRole('button', { name: '연관추천', exact: true });
const card = (page) => page.locator('#recCard');
const rows = (page) => card(page).locator('.recRow');
const names = (page) => rows(page).locator('.name').allInnerTexts().then((l) => l.map((t) => t.trim()));
const recEdge = (page, from, to) => page.locator(`.react-flow__edge.rec[data-id="rec:${from}>${to}"]`);
const recEdges = (page) => page.locator('.react-flow__edge.rec');

async function reveal(page, id) {
  for (let i = 0; i < 10; i++) {
    const [n, m] = [await nodeOf(page, id).boundingBox(), await page.locator('#map').boundingBox()];
    if (n && n.x > m.x + 20 && n.y > m.y + 60 && n.x + n.width < m.x + m.width - 20 && n.y + n.height < m.y + m.height - 60) return;
    await page.click('#zOut');
    await sleep(300);
  }
}
const fwin = (page) => page.locator('.fwin');
const fixed = (page) => page.locator('aside.panel:not(.float)');
async function closeWins(page) {
  for (let i = 0; i < 10 && (await fwin(page).count()); i++) {
    const n = await fwin(page).count();
    await fwin(page).first().getByRole('button', { name: '모두 닫기', exact: true }).click();
    await until(async () => (await fwin(page).count()) < n, '작은 창 닫힘', 3000);
  }
}
async function openWin(page, id) {
  await closeWins(page);
  await reveal(page, id);
  await nodeOf(page, id).dblclick();
  await fwin(page).waitFor();
  await recBtn(page).waitFor();
}
async function recommend(page, id) {
  await openWin(page, id);
  await closeWins(page);
  await recBtn(page).click();
}
async function dockPanel(page, id) {
  await openWin(page, id);
  await fwin(page).getByRole('button', { name: '패널로 접기', exact: true }).click();
  await fixed(page).waitFor();
  await fwin(page).waitFor({ state: 'detached', timeout: 3000 });
}
async function edgeOn(page, from, to, timeout) {
  const line = recEdge(page, from, to).locator('.react-flow__edge-path').first();
  await line.waitFor({ state: 'attached', timeout });
  assert.match(await line.getAttribute('d') || '', /^M\s*-?[\d.]+[ ,]-?[\d.]+/, `추천 간선 ${from}>${to} 경로`);
}
async function waitRows(page, n) {
  await until(async () => (await rows(page).count()) === n, `추천 ${n}개`, 60000);
}

const relateCalls = (sb) => calls(sb).filter((c) => c.args.join('\n').includes('picks'));
const modelOf = (c) => c.args[c.args.indexOf('--model') + 1];
const jsonl = (sb, name) => {
  const f = path.join(sb.cli, name);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

const picks = (list, extra = {}) => ({ match: 'picks', result: { picks: list.map(([t, kind, name, why]) => ({ id: { $node: t }, kind, name, why })) }, ...extra });
const ask = (q, answer) => ({ match: q, raw: JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify({ situation: '실내', placement: { mode: 'new', targetId: null, title: q }, relatedIds: [], knowledge: true, children: [] })}` }) });

async function send(page, q) {
  await page.fill('#q', q);
  await page.click('#send');
  await page.locator('#log .ai').last().waitFor({ timeout: 30000 });
  await page.locator('#log .keepBtn').last().waitFor({ timeout: 30000 });
  await keep(page);
}

async function makeOnMap(page, title, answer) {
  const box = await page.locator('#map').boundingBox();
  await page.mouse.move(box.x + 40, box.y + box.height - 60);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await page.locator('#makeNode').click();
  const panel = fixed(page);
  await panel.locator('[aria-label="제목"]').click();
  await page.keyboard.type(title);
  await panel.locator('[aria-label="답"]').click();
  await page.keyboard.type(answer);
  await page.keyboard.press('Meta+s');
  await until(async () => (await listMap(page)).nodes.some((n) => n.title === title), `지도에서 만든 노드 ${title}`, 10000);
}

const BASE = [['파이썬 튜플', '튜플은 바꿀 수 없는 순서 있는 묶음이다'], ['자바 배열 정렬', 'Arrays.sort 메서드로 배열을 정렬한다']];

test('T130 지도에서 만든 노드는 연관 추천을 자동으로 시작해 카드에 결과를 띄운다', O, () => withApp(async ({ sb, page }) => {
  await seed(page, BASE);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await openMap(page);
  await makeOnMap(page, '파이썬 리스트 정렬', 'sort 메서드로 리스트를 정렬한다');
  await card(page).waitFor({ timeout: 30000 });
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['자바 배열 정렬']);
  const rel = relateCalls(sb);
  assert.equal(rel.length, 1, '자동 추천 호출 1번');
  assert.ok(rel[0].args.join('\n').includes('파이썬 리스트 정렬'), '새 노드가 기준인 추천');
}));

test('T131 채팅 답으로 생긴 노드도 지도가 열려 있으면 자동 추천을 시작하고 claude haiku로 검증한다(지도 닫힘이면 시작 안 함)', O, () => withApp(async ({ sb, page }) => {
  await seed(page, BASE);
  const Q0 = '튜플은 왜 못 바꿔요?';
  const Q = '리스트 정렬은 어떻게 해요?';
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']]), ask(Q0, '불변 자료형이라서요.'), ask(Q, 'sort 메서드로 정렬합니다.')]);
  await page.reload();
  await page.locator('#q').waitFor();
  assert.equal(await page.locator('#map').count(), 0, '지도 닫힘으로 시작');
  await send(page, Q0);
  await until(async () => (await listMap(page)).nodes.length === 3, '지도 닫힘 채팅 노드 저장', 10000);
  await sleep(4000);
  assert.equal(relateCalls(sb).length, 0, '지도 닫힘이면 추천 호출 없음');
  await page.click('#mapToggle');
  await page.locator('#map').waitFor();
  await sleep(3000);
  assert.equal(await card(page).count(), 0, '지도를 열어도 지난 노드 카드 없음');
  assert.equal(relateCalls(sb).length, 0, '지도를 열어도 지난 노드 추천 호출 없음');
  await send(page, Q);
  await card(page).waitFor({ timeout: 30000 });
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['자바 배열 정렬']);
  const rel = relateCalls(sb);
  assert.equal(rel.length, 1, '자동 추천 호출 1번');
  assert.ok(rel[0].args.join('\n').includes(Q.slice(0, 10)), '채팅 노드가 기준인 추천');
  assert.equal(modelOf(rel[0]), 'haiku');
  assert.equal(modelOf(calls(sb).find((c) => c.args.join('\n').includes(Q) && !c.args.join('\n').includes('picks'))), 'sonnet', '채팅 답은 고른 모델 그대로');
}));

test('T132 설정 끄기: 기본 켜짐, 끄면 지도·채팅 생성 모두 자동 시작 안 함, 다시 켜도 값 기억', O, () => withApp(async ({ sb, page }) => {
  await seed(page, BASE);
  const Q = '리스트 정렬은 어떻게 해요?';
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']]), ask(Q, 'sort 메서드로 정렬합니다.')]);
  await openMap(page);
  await page.click('#layoutBtn');
  const sw = page.getByRole('switch', { name: SWITCH });
  assert.equal(await sw.isChecked(), true, '기본 켜짐');
  await sw.uncheck();
  await openMap(page);
  await page.click('#layoutBtn');
  assert.equal(await page.getByRole('switch', { name: SWITCH }).isChecked(), false, '새로고침 뒤에도 꺼짐');
  await page.click('#layoutBtn');
  await send(page, Q);
  await makeOnMap(page, '파이썬 리스트 정렬', 'sort 메서드로 리스트를 정렬한다');
  await sleep(5000);
  assert.equal(await card(page).count(), 0, '카드 없음');
  assert.equal(relateCalls(sb).length, 0, '추천 호출 없음');
  const made = (await listMap(page)).nodes.find((n) => n.title === '파이썬 리스트 정렬');
  await recommend(page, made.id);
  await waitRows(page, 1);
  assert.equal(relateCalls(sb).length, 1, '수동 추천은 그대로');
  await page.click('#layoutBtn');
  await page.getByRole('switch', { name: SWITCH }).check();
  await openMap(page);
  await page.click('#layoutBtn');
  assert.equal(await page.getByRole('switch', { name: SWITCH }).isChecked(), true, '다시 켠 값 기억');
}));

const MIX = [
  ['파이썬 리스트 정렬', 'sort 메서드는 리스트를 제자리에서 정렬하고 sorted 함수는 새 리스트를 돌려준다'],
  ['파이썬 튜플', '튜플은 바꿀 수 없는 순서 있는 묶음이다'],
  ['자바 배열 정렬', 'Arrays.sort 메서드로 배열을 정렬한다'],
  ['몬스테라 물주기', '겉흙이 마르면 물을 흠뻑 준다'],
  ['파이썬 딕셔너리', '키와 값을 짝지어 저장하는 자료형이다'],
  ['정렬 알고리즘', '퀵 정렬과 병합 정렬은 비교 기반 정렬이다'],
  ['리스트 정렬 sort sorted 메서드 함수 제자리 새 리스트', '김치 담그는 법과 배추 절이기'],
  ['자바스크립트 배열', 'map filter reduce로 배열을 다룬다'],
];
const words = (s) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => [...w].length >= 2));
const jaccard = (a, b) => { const x = words(a), y = words(b); const both = [...x].filter((w) => y.has(w)).length; return both / new Set([...x, ...y]).size; };

async function expected() {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = CACHE;
  env.allowRemoteModels = false;
  const embed = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  const vec = async ([t, a]) => Array.from((await embed(`passage: ${t}\n${t}\n${a}`, { pooling: 'mean', normalize: true })).data);
  const text = ([t, a]) => `${t} ${t} ${a}`;
  const base = await vec(MIX[0]);
  const out = [];
  for (const n of MIX.slice(1)) {
    const v = await vec(n);
    const cos = v.reduce((s, x, i) => s + x * base[i], 0), jac = jaccard(text(MIX[0]), text(n));
    out.push({ title: n[0], cos, jac, score: 0.8 * cos + 0.2 * jac });
  }
  return out;
}

test('T133 후보 점수 = 0.8·코사인 + 0.2·Jaccard: Haiku에 넘기는 후보 5개와 카드의 점수 구성', O, async () => {
  const want = await expected();
  const byMix = [...want].sort((a, b) => b.score - a.score), byCos = [...want].sort((a, b) => b.cos - a.cos);
  const top = byMix.slice(0, 5).map((r) => r.title), rest = byMix.slice(5).map((r) => r.title);
  assert.notDeepEqual(new Set(top), new Set(byCos.slice(0, 5).map((r) => r.title)), '전제: 코사인만의 상위 5개와 다르다');
  await withApp(async ({ sb, page }) => {
    const ids = await seed(page, MIX);
    const three = byMix.slice(0, 3).map((r) => r.title);
    setResponses(sb, [picks(three.map((t) => [t, 'rel', '관련', `${t} 근거.`]))]);
    await openMap(page);
    await recommend(page, ids[MIX[0][0]]);
    await waitRows(page, 3);
    const rel = relateCalls(sb);
    assert.equal(rel.length, 1);
    assert.equal(modelOf(rel[0]), 'haiku', '검증 모델은 claude haiku');
    const prompt = rel[0].args.join('\n');
    for (const t of top) assert.ok(prompt.includes(ids[t]), `합산 상위 후보 ${t}가 Haiku 입력에 있다`);
    for (const t of rest) assert.ok(!prompt.includes(ids[t]), `합산 하위 후보 ${t}는 Haiku 입력에 없다`);
    assert.deepEqual(await names(page), three);
    for (const t of three) {
      const label = (await rows(page).filter({ hasText: t }).first().locator('.score').innerText()).trim();
      const m = label.match(/(\d\.\d\d) \(뜻 (\d\.\d\d) · 단어 (\d\.\d\d)\)/);
      assert.ok(m, `점수 구성 표시 형식: ${label}`);
      const [total, cos, jac] = m.slice(1).map(Number);
      const w = want.find((r) => r.title === t);
      assert.equal(jac.toFixed(2), w.jac.toFixed(2), `${t} 단어 점수`);
      assert.ok(Math.abs(cos - w.cos) <= 0.01, `${t} 뜻 점수 ${cos} ≈ ${w.cos}`);
      assert.ok(Math.abs(total - (0.8 * cos + 0.2 * jac)) <= 0.011, `${t} 합산 = 0.8·뜻 + 0.2·단어`);
      assert.ok(Math.abs(total - w.score) <= 0.015, `${t} 합산 ${total} ≈ ${w.score}`);
    }
  });
});

test('T134 Haiku가 고른 후보를 점수 높은 순으로 최대 3개, 관계 이름·종류와 근거를 카드에 보인다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '정렬과 탐색'], ['가', '정렬 하나'], ['나', '정렬 둘'], ['다', '정렬 셋'], ['라', '정렬 넷']]);
  setResponses(sb, [picks([['라', 'flow', '다음 단계', '라 근거.'], ['가', 'vs', '반대 입장', '가 근거.'], ['다', 'solve', '해결책', '다 근거.'], ['나', 'rel', '비슷함', '나 근거.']])]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 3);
  assert.deepEqual(await names(page), ['다', '라', '가']);
  assert.deepEqual((await rows(page).locator('.rel').allInnerTexts()).map((t) => t.trim()), ['관계: 해결책 · 해결', '관계: 다음 단계 · 흐름', '관계: 반대 입장 · 대립']);
  assert.deepEqual((await rows(page).locator('.why').allInnerTexts()).map((t) => t.trim()), ['다 근거.', '라 근거.', '가 근거.']);
}));

test('T135 계산 중에는 카드에 진행 바·문구·[취소]를 보이고 끝나면 결과로 바뀐다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['느린 기준', `정렬 ${SLOW_MARK}`], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']], { match: SLOW_MARK, delay: 6000 })]);
  await openMap(page);
  await recommend(page, ids['느린 기준']);
  await card(page).waitFor({ timeout: 5000 });
  await card(page).getByRole('progressbar').waitFor({ timeout: 5000 });
  await card(page).getByText(LOADING, { exact: true }).waitFor({ timeout: 5000 });
  await card(page).getByRole('button', { name: '취소', exact: true }).waitFor({ timeout: 5000 });
  assert.equal(await rows(page).count(), 0, '계산 중에는 결과 없음');
  await waitRows(page, 1);
  assert.equal(await card(page).getByRole('progressbar').count(), 0, '끝나면 진행 바 없음');
  assert.equal(await card(page).getByText(LOADING).count(), 0, '끝나면 문구 없음');
  assert.equal(await card(page).getByRole('button', { name: '취소', exact: true }).count(), 0, '끝나면 [취소] 없음');
}));

test('T136 [취소]는 Haiku 프로세스를 끝내고 결과를 띄우지 않으며, 다시 요청하기 전까지 띄우지 않는다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['느린 기준', `정렬 ${SLOW_MARK}`], ...BASE]);
  const slow = picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']], { match: SLOW_MARK, delay: 6000 });
  setResponses(sb, [slow]);
  await openMap(page);
  await recommend(page, ids['느린 기준']);
  await until(() => jsonl(sb, 'started.jsonl').length === 1, 'Haiku 프로세스 시작', 30000);
  const { pid } = jsonl(sb, 'started.jsonl')[0];
  await card(page).getByRole('button', { name: '취소', exact: true }).click();
  await card(page).waitFor({ state: 'detached', timeout: 2000 });
  await until(() => !alive(pid), `프로세스 ${pid} 종료`, 3000);
  await sleep(7000);
  assert.equal(jsonl(sb, 'finished.jsonl').length, 0, '취소한 프로세스는 끝까지 돌지 않았다');
  assert.equal(await card(page).count(), 0, '취소 뒤 카드 없음');
  assert.equal(await recEdges(page).count(), 0, '취소 뒤 추천 간선 없음');
  await openWin(page, ids['느린 기준']);
  await closeWins(page);
  await sleep(2000);
  assert.equal(await card(page).count(), 0, '다시 요청하기 전에는 카드 없음');
  assert.equal(jsonl(sb, 'started.jsonl').length, 1, '다시 요청하기 전에는 호출 없음');
  setResponses(sb, [{ ...slow, delay: 0 }]);
  await recBtn(page).click();
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['자바 배열 정렬']);
}));

test('T137 새 추천을 시작하면 진행 중인 이전 추천을 취소하고 카드를 그 노드 것으로 바꾼다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['느린 기준', `정렬 ${SLOW_MARK}`], ['빠른 기준', '정렬 빠름'], ...BASE]);
  await link(page, ids['느린 기준'], ids['빠른 기준']);
  setResponses(sb, [
    picks([['파이썬 튜플', 'rel', '느린 관계', '느린 근거.']], { match: SLOW_MARK, delay: 8000 }),
    picks([['자바 배열 정렬', 'rel', '빠른 관계', '빠른 근거.']]),
  ]);
  await openMap(page);
  await recommend(page, ids['느린 기준']);
  await until(() => jsonl(sb, 'started.jsonl').some((x) => x.match === SLOW_MARK), '느린 추천 시작', 30000);
  const { pid } = jsonl(sb, 'started.jsonl').find((x) => x.match === SLOW_MARK);
  await recommend(page, ids['빠른 기준']);
  await until(() => !alive(pid), '이전 추천 프로세스 종료', 5000);
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['자바 배열 정렬']);
  assert.equal(await card(page).count(), 1, '카드는 하나');
  await edgeOn(page, ids['빠른 기준'], ids['자바 배열 정렬'], 5000);
  await sleep(9000);
  assert.deepEqual(await names(page), ['자바 배열 정렬'], '이전 추천 결과가 나중에 끼어들지 않는다');
  assert.equal(jsonl(sb, 'finished.jsonl').filter((x) => x.match === SLOW_MARK).length, 0);
}));

test('T138 노드를 더블클릭하면 지도 위 작은 창이 열리고 지도 도구줄에 [연관추천]이 생겨 그 노드를 추천한다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await openMap(page);
  assert.equal(await recBtn(page).count(), 0, '더블클릭 전에는 버튼 없음');
  await openWin(page, ids['기준 지식']);
  assert.equal(await fwin(page).count(), 1, '더블클릭으로 작은 창 하나');
  assert.ok((await fwin(page).innerText()).includes('기준 지식'), '작은 창은 더블클릭한 노드');
  assert.equal(await card(page).count(), 0, '버튼을 누르기 전에는 카드 없음');
  assert.equal(relateCalls(sb).length, 0);
  await closeWins(page);
  assert.equal(await recBtn(page).count(), 1, '작은 창을 닫아도 버튼 유지');
  await recBtn(page).click();
  await waitRows(page, 1);
  assert.ok(relateCalls(sb)[0].args.join('\n').includes('기준 지식'), '더블클릭한 노드가 기준');
  await edgeOn(page, ids['기준 지식'], ids['자바 배열 정렬'], 5000);
}));

test('T139 [연관추천]과 카드는 지도 빈 곳 클릭으로 사라지고, [연관추천]은 노드 삭제로도 사라진다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + 40, box.y + box.height - 60);
  await recBtn(page).waitFor({ state: 'detached', timeout: 3000 });
  await card(page).waitFor({ state: 'detached', timeout: 3000 });
  assert.equal(await recEdges(page).count(), 0, '빈 곳 클릭으로 추천 간선 없음');
  await openWin(page, ids['기준 지식']);
  await closeWins(page);
  await nodeOf(page, ids['기준 지식']).click({ button: 'right' });
  await page.locator('#nodeMenu').getByRole('menuitem', { name: '삭제', exact: true }).click();
  await page.locator('#delDlg').getByRole('button', { name: '삭제', exact: true }).click();
  await until(async () => !(await listMap(page)).nodes.some((n) => n.id === ids['기준 지식']), '노드 삭제', 10000);
  await recBtn(page).waitFor({ state: 'detached', timeout: 3000 });
  assert.equal(await card(page).count(), 0);
  assert.equal(await recEdges(page).count(), 0);
}));

const widen = (app) => app.evaluate(({ BrowserWindow, screen }) => {
  const w = BrowserWindow.getAllWindows().find((x) => !x.webContents.getURL().includes('node='));
  const area = screen.getDisplayMatching(w.getBounds()).workArea;
  w.setBounds({ x: area.x, y: area.y, width: Math.min(area.width, 1600), height: Math.min(area.height, 900) });
});
const rect = (page, sel) => page.locator(sel).first().boundingBox();
const meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
async function topRight(page, msg) {
  const [c, m, bar] = [await rect(page, '#recCard'), await rect(page, '#map'), await rect(page, '#mapbar')];
  assert.ok(c.x >= m.x && c.y >= m.y && c.x + c.width <= m.x + m.width + 1 && c.y + c.height <= m.y + m.height + 1, `${msg}: 카드가 지도 안 ${JSON.stringify({ c, m })}`);
  assert.ok(m.x + m.width - (c.x + c.width) <= 32, `${msg}: 지도 오른쪽 끝에 붙음 ${JSON.stringify({ c, m })}`);
  assert.ok(c.y - m.y <= 120, `${msg}: 지도 위쪽 ${JSON.stringify({ c, m })}`);
  assert.ok(!meets(c, bar), `${msg}: 도구줄을 가리지 않음 ${JSON.stringify({ c, bar })}`);
  return c;
}

test('T140 카드 위치: 고정 패널 펼침이면 패널 바로 왼쪽, 접힘이면 접힌 패널 왼쪽, 지도 위 작은 창이 열려 있어도 지도 우측 상단', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await widen(app);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  assert.equal(await page.locator('#map #recCard').count(), 1, '카드는 지도 영역 안');
  await dockPanel(page, ids['기준 지식']);
  assert.equal(await card(page).count(), 1, '고정 패널을 열어도 카드 유지');
  const panel = fixed(page);
  let c = await topRight(page, '펼침');
  let p = await panel.boundingBox();
  assert.ok(!meets(c, p) && p.x - (c.x + c.width) >= 0 && p.x - (c.x + c.width) <= 40, `펼침: 패널 바로 왼쪽 ${JSON.stringify({ c, p })}`);
  await page.click('#pbtn');
  await page.locator('aside.panel.fold').waitFor();
  await sleep(500);
  c = await topRight(page, '접힘');
  p = await panel.boundingBox();
  assert.ok(!meets(c, p) && p.x - (c.x + c.width) >= 0 && p.x - (c.x + c.width) <= 40, `접힘: 접힌 패널 왼쪽 ${JSON.stringify({ c, p })}`);
  await page.click('#pbtn');
  await page.locator('#pclose').click();
  await fixed(page).waitFor({ state: 'detached', timeout: 3000 });
  await recBtn(page).click();
  await waitRows(page, 1);
  await openWin(page, ids['기준 지식']);
  await sleep(500);
  assert.equal(await fwin(page).count(), 1, '작은 창이 열린 상태');
  assert.equal(await card(page).count(), 1, '작은 창으로 열어도 카드 유지');
  await topRight(page, '작은 창');
}));

test('T141 지식 패널 안에는 연관 추천 칸이 없다(기존 노드·지도에서 새로 만드는 노드 모두)', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  const SLOTS = ['.recs', '#recRun', '.recRow', '#recCard'];
  const none = async (where, msg) => {
    assert.ok((await where.count()) >= 1, `${msg} 열림`);
    for (const sel of SLOTS) assert.equal(await where.locator(sel).count(), 0, `${msg} 안 ${sel} 없음`);
    assert.ok(!(await where.allInnerTexts()).some((t) => t.includes('연관 추천')), `${msg} 안 연관 추천 글 없음`);
  };
  await openWin(page, ids['기준 지식']);
  await none(fwin(page), '작은 창');
  await dockPanel(page, ids['기준 지식']);
  await none(fixed(page), '고정 패널');
  await page.locator('#pclose').click();
  await fixed(page).waitFor({ state: 'detached', timeout: 3000 });
  await makeOnMap(page, '새로 만든 지식', '정렬 내용');
  await sleep(1000);
  await none(fixed(page), '새 노드 고정 패널');
  const made = (await listMap(page)).nodes.find((n) => n.title === '새로 만든 지식');
  await openWin(page, made.id);
  await none(fwin(page), '새 노드 작은 창');
}));

test('T142 항목을 누르면 그 관계로 잇고 `연결됨`, 1순위 깜빡임 간선과 마우스 올림 간선은 그대로', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ['가', '정렬 하나'], ['나', '정렬 둘']]);
  setResponses(sb, [picks([['가', 'flow', '다음 단계', '가 근거.'], ['나', 'vs', '반대 입장', '나 근거.']])]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 2);
  const from = ids['기준 지식'];
  await edgeOn(page, from, ids['가'], 5000);
  assert.equal(await recEdges(page).count(), 1, '1순위 간선 하나');
  const anim = await recEdge(page, from, ids['가']).locator('.react-flow__edge-path').evaluate((el) => getComputedStyle(el).animationName);
  assert.notEqual(anim, 'none', '1순위 간선 깜빡임');
  await rows(page).nth(1).hover();
  await edgeOn(page, from, ids['나'], 3000);
  await rows(page).nth(0).click();
  await rows(page).nth(0).locator('.doneMsg', { hasText: '연결됨' }).waitFor({ timeout: 5000 });
  const { links } = await listMap(page);
  const made = links.find((l) => l.source === from && l.target === ids['가']);
  assert.ok(made, '기준 → 가 선 생성');
  assert.equal(made.kind, 'flow');
  await page.mouse.move(5, 5);
  await edgeOn(page, from, ids['나'], 3000);
  assert.equal(await recEdge(page, from, ids['가']).count(), 0, '이은 항목은 1순위 간선에서 빠진다');
}));

test('T143 [무시]는 목록에서 지우고 다시 추천해도 안 나오며, [닫기]는 카드와 추천 간선을 없앤다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ['가', '정렬 하나'], ['나', '정렬 둘']]);
  setResponses(sb, [picks([['가', 'rel', '비슷함', '가 근거.'], ['나', 'rel', '비슷함', '나 근거.']])]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 2);
  await rows(page).filter({ hasText: '가' }).getByRole('button', { name: '무시', exact: true }).click();
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['나']);
  await card(page).getByRole('button', { name: '닫기', exact: true }).click();
  await card(page).waitFor({ state: 'detached', timeout: 3000 });
  assert.equal(await recEdges(page).count(), 0, '닫으면 추천 간선 없음');
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['나'], '무시한 항목은 다시 안 나온다');
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  assert.deepEqual(await names(page), ['나'], '새로고침 뒤에도 무시 유지');
}));

test('T144 Haiku 호출이 실패하면 카드에 실패 문구를 보이고 진행 바는 없다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [{ match: 'picks', raw: '', exit: 1 }]);
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await card(page).getByText('추천하지 못했어요').waitFor({ timeout: 30000 });
  assert.equal(await card(page).getByRole('progressbar').count(), 0);
  assert.equal(await rows(page).count(), 0);
  await card(page).getByRole('button', { name: '닫기', exact: true }).click();
  await card(page).waitFor({ state: 'detached', timeout: 3000 });
}));

test('T145 후보가 없으면 Haiku를 부르지 않고 `추천할 지식이 없어요`를 보인다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['혼자인 지식', '다른 지식이 없다']]);
  setResponses(sb, [picks([])]);
  await openMap(page);
  await recommend(page, ids['혼자인 지식']);
  await card(page).getByText('추천할 지식이 없어요').waitFor({ timeout: 30000 });
  assert.equal(relateCalls(sb).length, 0);
  assert.equal(await rows(page).count(), 0);
}));

async function fits(page, msg) {
  await sleep(500);
  const [c, m] = [await rect(page, '#recCard'), await rect(page, '#map')];
  const gap = m.x + m.width - (c.x + c.width);
  const at = JSON.stringify({ c, m });
  assert.ok(c.x >= m.x && c.y >= m.y && c.x + c.width <= m.x + m.width + 1 && c.y + c.height <= m.y + m.height + 1, `${msg}: 카드 전체가 지도 안 ${at}`);
  assert.ok(gap >= 0 && gap <= 32, `${msg}: 지도 오른쪽 끝에 붙음 ${at}`);
  assert.ok(c.y - m.y <= 120, `${msg}: 지도 위쪽 ${at}`);
  assert.ok(c.x - m.x >= gap - 1, `${msg}: 왼쪽 여백이 오른쪽 여백 이상 ${at}`);
  assert.ok(Math.abs(c.width - Math.min(280, m.width - 2 * gap)) <= 1, `${msg}: 폭 = min(280, 지도 폭 - 좌우 여백) ${at}`);
  return { c, m };
}
async function narrowWithPanel(page, ids) {
  await openMap(page);
  await recommend(page, ids['기준 지식']);
  await waitRows(page, 1);
  await dockPanel(page, ids['기준 지식']);
  const m = await rect(page, '#map');
  assert.ok(m.width < 308, `전제: 기본 창에서 고정 패널을 펴면 지도가 카드보다 좁다 ${JSON.stringify(m)}`);
}

test('T146 기본 창에서 고정 패널을 펴 지도가 좁으면 카드 폭을 줄여 카드 전체가 지도 안 우측 상단에 들어간다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await narrowWithPanel(page, ids);
  const { c } = await fits(page, '좁은 지도');
  assert.ok(c.width < 280, `좁은 지도에서 카드 폭이 줄었다 ${c.width}`);
  assert.equal(await rows(page).count(), 1, '줄어든 카드에도 결과 행 유지');
}));

test('T147 넓은 창에서는 카드 폭 280을 유지하고, 창을 넓히면 새로고침 없이 바로 280으로 돌아온다', O, () => withApp(async ({ sb, app, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await narrowWithPanel(page, ids);
  const narrow = await fits(page, '창 넓히기 전');
  assert.ok(narrow.c.width < 280, `넓히기 전 폭이 줄어 있다 ${narrow.c.width}`);
  await widen(app);
  const wide = await fits(page, '창 넓힌 뒤');
  assert.ok(Math.abs(wide.c.width - 280) <= 1, `넓은 창에서 폭 280 ${wide.c.width}`);
}));

test('T148 고정 패널을 접고 펼 때 카드 폭이 지도 폭을 따라 바뀐다', O, () => withApp(async ({ sb, page }) => {
  const ids = await seed(page, [['기준 지식', '배열 정렬'], ...BASE]);
  setResponses(sb, [picks([['자바 배열 정렬', 'rel', '같은 정렬', '둘 다 정렬을 다룬다.']])]);
  await narrowWithPanel(page, ids);
  const open = await fits(page, '펼침');
  await page.click('#pbtn');
  await page.locator('aside.panel.fold').waitFor();
  const folded = await fits(page, '접힘');
  assert.ok(folded.m.width > open.m.width, `전제: 접으면 지도가 넓어진다 ${JSON.stringify({ open: open.m, folded: folded.m })}`);
  assert.ok(folded.c.width > open.c.width, `접으면 카드 폭이 늘어난다 ${JSON.stringify({ open: open.c.width, folded: folded.c.width })}`);
  await page.click('#pbtn');
  await page.locator('aside.panel.fold').waitFor({ state: 'detached' });
  const again = await fits(page, '다시 펼침');
  assert.ok(Math.abs(again.c.width - open.c.width) <= 1, `다시 펴면 처음 폭으로 ${JSON.stringify({ open: open.c.width, again: again.c.width })}`);
}));
