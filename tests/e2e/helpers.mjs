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
export const A1 = '겉흙 2~3cm가 마르면 흠뻑 주세요. 봄 실내 기준 7~10일에 한 번입니다.';

/** 지금 앱이 받는 CLI 출력: 답 본문 + <<<META>>> + JSON */
export function reply(answer, meta = {}) {
  const info = { situation: '실내', placement: { mode: 'new', targetId: null, title: `${answer} 제목` }, relatedIds: [], ...meta };
  return { raw: JSON.stringify({ type: 'result', is_error: false, result: `${answer}\n<<<META>>>\n${JSON.stringify(info)}` }) };
}

/** 테스트마다 임시 폴더: APP_DB 경로, 가짜 CLI 폴더, userData */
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

/** 임시 APP_DB·userData로 앱을 열고 모델을 Sonnet(가짜 CLI)으로 둔다 */
export async function launch(sb, extraEnv = {}) {
  fs.mkdirSync(sb.cli, { recursive: true });
  if (!fs.existsSync(path.join(sb.cli, 'responses.json'))) setResponses(sb, [{ raw: '', exit: 1, stderr: '응답 미설정' }]);
  const env = { ...process.env, APP_DB: sb.db, CLAUDE_BIN: FAKE, FAKE_CLI_DIR: sb.cli, APP_PROFILE_DIR: path.join(sb.dir, 'profile'), ...extraEnv };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${path.join(sb.dir, 'user')}`], cwd: ROOT, env, timeout: 30000 });
  const page = await app.firstWindow();
  await page.locator('#q').waitFor();
  await useSonnet(page);
  return { app, page };
}

/** 앱 실행 → fn(page) → 종료 */
export async function withApp(sb, fn, extraEnv) {
  const { app, page } = await launch(sb, extraEnv);
  try { return await fn(page, app); } finally { await app.close().catch(() => {}); }
}

/** 앱의 저장 경로로 새 지식을 심고 다시 읽는다. [[제목, 질문, 답], ...] → {제목: id} */
export async function seed(page, list) {
  const ids = await page.evaluate(async (items) => {
    const out = {};
    for (const [title, question, answer] of items) out[title] = await window.api.save({ mode: 'new', targetId: null, title, question, answer, situation: '실내' });
    return out;
  }, list);
  await page.reload();
  await page.locator('#q').waitFor();
  return ids;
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
export const errors = (page) => page.locator('#log .err');

export async function openMap(page) {
  if (!(await page.locator('#map').count())) await page.click('#mapToggle');
  await page.locator('#map').waitFor();
}

/** 질문 보내기 → 답(삭제 버튼, 자동 저장까지 끝난 뒤)이나 오류 문구가 하나 더 뜰 때까지 기다린다 */
export async function ask(page, q) {
  const done = page.locator('#log .dropBtn, #log .err');
  const n = await done.count();
  await page.fill('#q', q);
  await page.click('#send');
  await until(async () => (await done.count()) > n, '답이나 오류 문구', 15000);
  await keep(page);
}

export async function keep(page) {
  const btn = page.locator('#log .keepBtn').last();
  if (!(await btn.count())) return;
  await btn.click();
  await btn.waitFor({ state: 'detached', timeout: 15000 });
}

export function viewport(page) {
  return page.locator('.react-flow__viewport').evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { x: m.e, y: m.f, scale: m.a };
  });
}
