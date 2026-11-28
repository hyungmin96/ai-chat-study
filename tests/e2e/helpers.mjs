// e2e 공용 도우미: 앱 실행(Playwright _electron), 가짜 CLI 응답, sqlite3 조회, 화면 조작.
// 선택자는 docs/pm/brief.html과 React Flow 기본 클래스(docs/dev/test-cases.md "선택자" 절).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { _electron } from 'playwright';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FAKE = path.join(ROOT, 'tests/fixtures/fake-claude.mjs');

process.env.CODEX_BIN = process.env.AGY_BIN = '/usr/bin/false';

export async function useSonnet(page) {
  await page.evaluate(() => localStorage.setItem('model', JSON.stringify('Sonnet')));
  await page.reload();
  await page.locator('#q').waitFor();
}

export const Q1 = '몬스테라 물은 얼마나 자주 줘요?';
export const Q2 = '겨울 베란다에 둔 몬스테라는 물을 얼마나 줘요?';
export const Q3 = '흙이 축축하면 어떻게 해요?';
export const TITLE1 = '몬스테라 물주기';
export const TITLE2 = '겨울 베란다 물주기';
export const A1 = '겉흙 2~3cm가 마르면 흠뻑 주세요. 봄 실내 기준 7~10일에 한 번입니다.';
export const A2 = '겨울 베란다는 흙이 늦게 마릅니다. 2~3주에 한 번 낮에 주세요.';
export const A3 = '흙이 계속 축축하면 물주기를 멈추고 통풍이 되는 곳에 두세요.';
export const EXPL = '봄 실내는 증발이 빨라 주기가 짧고, 겨울 베란다는 흙이 늦게 말라 주기가 깁니다.';

// 모든 응답에 explanation을 넣어 ask·compare 어느 호출이든 받을 수 있게 한다
const res = (match, answer, situation, placement, relatedIds = []) =>
  ({ match, result: { answer, situation, placement, relatedIds, explanation: EXPL } });
export const R1 = res(Q1, A1, '봄, 실내', { mode: 'new', targetId: null, title: TITLE1 });
export const R2 = res(Q2, A2, '겨울, 베란다', { mode: 'branch', targetId: { $node: TITLE1 }, title: TITLE2 }, [{ $node: TITLE1 }]);
export const R3 = res(Q3, A3, '실내', { mode: 'append', targetId: { $node: TITLE1 }, title: TITLE1 }, [{ $node: TITLE1 }]);
export const newTopic = (q, title, answer = `${title} 답`, situation = '일상') =>
  res(q, answer, situation, { mode: 'new', targetId: null, title });
export const appendTo = (q, target, answer, situation = '실내') =>
  res(q, answer, situation, { mode: 'append', targetId: { $node: target }, title: target }, [{ $node: target }]);

/** 테스트마다 임시 폴더: APP_DB 경로와 가짜 CLI 폴더 */
export function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-study-'));
  return { dir, db: path.join(dir, 'app.db'), cli: path.join(dir, 'cli') };
}

export function setResponses(sb, list) {
  fs.mkdirSync(sb.cli, { recursive: true });
  fs.writeFileSync(path.join(sb.cli, 'responses.json'), JSON.stringify(list));
  fs.rmSync(path.join(sb.cli, 'calls.jsonl'), { force: true });
}

export function calls(sb) {
  const f = path.join(sb.cli, 'calls.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}

/** 앱 실행. Electron이 쓰는 진입점(package.json main, 없으면 index.js)이 없으면 바로 실패한다(구현 없음). */
export async function launch(sb, extraEnv = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const entry = path.join(ROOT, pkg.main || 'index.js');
  assert.ok(fs.existsSync(entry), `앱 진입점 없음(구현 없음): ${path.relative(ROOT, entry)}`);
  fs.mkdirSync(sb.cli, { recursive: true });
  if (!fs.existsSync(path.join(sb.cli, 'responses.json'))) setResponses(sb, [{ raw: '', exit: 1, stderr: '응답 미설정' }]);
  const env = { ...process.env, APP_DB: sb.db, CLAUDE_BIN: FAKE, FAKE_CLI_DIR: sb.cli, ...extraEnv };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  const app = await _electron.launch({ args: ['.'], cwd: ROOT, env, timeout: 30000 });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

/** 앱 실행 → fn(page) → 종료 */
export async function withApp(sb, fn, extraEnv) {
  const { app, page } = await launch(sb, extraEnv);
  try { return await fn(page, app); } finally { await app.close().catch(() => {}); }
}

/** 응답 목록으로 앱을 띄워 질문들을 보내고 저장한 뒤 닫는다(시작 DB 만들기). 가짜 CLI 응답은 그대로 남긴다. */
export async function seed(sb, list, questions = list.map((r) => r.match)) {
  setResponses(sb, list);
  await withApp(sb, async (page) => {
    for (const q of questions) { await ask(page, q); await saveCard(page); }
  });
}

/** sqlite3 CLI로 APP_DB 조회 → {code, out} */
export function sql(db, query) {
  const r = spawnSync('sqlite3', [db, query], { encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

export async function until(fn, msg, ms = 10000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`${msg} (마지막 값: ${last})`);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 화면 요소
export const nodes = (page) => page.locator('.react-flow__node');
export const node = (page, title) => page.locator('.react-flow__node', { hasText: title });
export const edges = (page) => page.locator('.react-flow__edge');
export const card = (page) => page.locator('#log .card');
export const errors = (page) => page.locator('#log .err');
export const saveBtn = (page) => card(page).getByRole('button', { name: '저장', exact: true });

/** 질문 입력·보내기 → 저장 제안 카드나 오류 문구가 뜰 때까지 기다린다 */
export async function ask(page, q) {
  await page.fill('#q', q);
  await page.click('#send');
  await page.locator('#log .card, #log .err').first().waitFor({ state: 'visible', timeout: 15000 });
}

/** 저장 제안 카드의 `저장` → 카드가 닫힐 때까지 */
export async function saveCard(page) {
  await saveBtn(page).click();
  await card(page).waitFor({ state: 'detached', timeout: 10000 });
}

/** 노드 클릭 → 지식 패널 문답 [{q, a, meta}] */
export async function timeline(page, title) {
  await node(page, title).click();
  await page.locator('#kp').waitFor({ state: 'visible' });
  return page.locator('#kpList > li').evaluateAll((lis) => lis.map((li) => ({
    q: li.querySelector('.q')?.textContent.trim(),
    a: li.querySelector('.a')?.textContent.trim(),
    meta: li.querySelector('.meta')?.textContent.trim() ?? '',
  })));
}

/** 오늘 날짜(월·일)가 들어 있는가: 11/26, 2026-11-26, 11월 26일 모두 허용 */
export function hasToday(text) {
  const d = new Date();
  return new RegExp(`(^|\\D)0?${d.getMonth() + 1}\\D{1,2}0?${d.getDate()}(\\D|$)`).test(text);
}

export function viewport(page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { x: m.e, y: m.f, scale: m.a };
  });
}
