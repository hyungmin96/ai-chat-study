import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { _electron } from 'playwright';
import { ROOT, FAKE, sandbox, setResponses, until, sleep, useSonnet } from './helpers.mjs';

const O = { timeout: 120000 };
const TITLES = Array.from({ length: 8 }, (_, i) => `탭넘김 지식 ${i + 1} 아주 긴 제목으로 탭 줄을 채운다`);

async function withApp(fn) {
  const sb = sandbox();
  setResponses(sb, [{ raw: '', exit: 1 }]);
  const env = { ...process.env, APP_DB: sb.db, CLAUDE_BIN: FAKE, FAKE_CLI_DIR: sb.cli };
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${path.join(sb.dir, 'user')}`], cwd: ROOT, env, timeout: 30000 });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await page.locator('#q').waitFor();
    await useSonnet(page);
    const ids = await page.evaluate(async (titles) => {
      const out = [];
      for (const title of titles) await window.api.save({ mode: 'new', targetId: null, title, question: title, answer: title, situation: '실내' });
      const map = await window.api.listMap();
      for (const t of titles) out.push(map.nodes.find((n) => n.title === t).id);
      return out;
    }, TITLES);
    await page.evaluate(() => localStorage.setItem('normalZoom', '10'));
    await page.reload();
    await page.locator('#q').waitFor();
    if (!(await page.locator('#map').count())) await page.click('#mapToggle');
    await page.locator('#map').waitFor();
    await sleep(500);
    await fn({ app, page, ids });
  } finally {
    await app.close().catch(() => {});
  }
}

const node = (page, id) => page.locator(`.react-flow__node[data-id="${id}"]`);
const openAll = async (page, ids) => { for (const id of ids) { await node(page, id).dispatchEvent('dblclick'); await sleep(250); } };
const hittable = (page, scope) => page.evaluate((sel) => [...document.querySelectorAll(`${sel} .ftab .tx, ${sel} .ftab .tt, ${sel} .tarr`)]
  .filter((b) => { const r = b.getBoundingClientRect(); const s = b.closest('.tscroll')?.getBoundingClientRect(); return !s || (r.left >= s.left && r.right <= s.right); })
  .map((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), scope);

async function checkStrip(page, scope) {
  const tabs = page.locator(`${scope} .ftab`);
  const strip = page.locator(`${scope} .tscroll`);
  assert.equal(await tabs.count(), TITLES.length);
  assert.ok(await strip.evaluate((e) => e.scrollWidth > e.clientWidth), '탭이 넘쳐야 한다');
  assert.ok(await strip.evaluate((e) => getComputedStyle(e).overflowX === 'auto'), '탭 줄은 가로 스크롤이 된다');
  assert.ok((await hittable(page, scope)).every(Boolean), '보이는 탭·닫기·넘김 버튼이 다른 요소에 가려지지 않는다');

  await strip.evaluate((e) => { e.scrollLeft = 0; e.dispatchEvent(new Event('scroll')); });
  await until(async () => (await page.locator(`${scope} .tarr[aria-label="오른쪽 탭 보기"]`).count()) === 1, '오른쪽 넘김 버튼', 3000);
  await page.locator(`${scope} .tarr[aria-label="오른쪽 탭 보기"]`).click();
  await until(async () => (await strip.evaluate((e) => e.scrollLeft)) > 0, '오른쪽 버튼으로 넘어감', 3000);
  await page.locator(`${scope} .tarr[aria-label="왼쪽 탭 보기"]`).waitFor();

  await strip.evaluate((e) => { e.scrollLeft = 0; });
  const box = await strip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);
  await until(async () => (await strip.evaluate((e) => e.scrollLeft)) > 0, '세로 휠로 가로 이동', 3000);

  const last = tabs.last();
  await last.scrollIntoViewIfNeeded();
  await last.locator('.tt').click();
  await until(async () => (await last.getAttribute('aria-selected')) === 'true', '마지막 탭 선택', 3000);

  const n = await tabs.count();
  await tabs.first().locator('.tx').click();
  await until(async () => (await tabs.count()) === n - 1, '탭 닫기', 3000);
}

test('T200 작은 창: 탭이 많으면 가로로 넘기고, 탭·닫기 버튼이 눌린다', O, () => withApp(async ({ page, ids }) => {
  await openAll(page, ids);
  await page.locator('.fwin').waitFor();
  await checkStrip(page, '.fwin');
}));

test('T201 옆 패널: 탭이 많으면 가로로 넘기고, 탭·닫기 버튼이 눌리며 창 끌기 영역에 막히지 않는다', O, () => withApp(async ({ page, ids }) => {
  await node(page, ids[0]).dispatchEvent('dblclick');
  await page.locator('.fwin [aria-label="패널로 접기"]').click();
  await page.locator('aside.panel:not(.float)').waitFor();
  await openAll(page, ids.slice(1));
  if (await page.locator('.fwin').count()) await page.locator('.fwin .fall').click();
  const scope = 'aside.panel:not(.float)';
  assert.equal(await page.locator(`${scope} .ftabs`).evaluate((e) => getComputedStyle(e).webkitAppRegion || getComputedStyle(e).getPropertyValue('-webkit-app-region')), 'no-drag');
  await checkStrip(page, scope);
}));
