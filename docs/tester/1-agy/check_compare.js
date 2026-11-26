const { _electron: electron } = require('playwright');
const path = require('path');

async function run() {
  const appPath = path.resolve(__dirname, '../../..');
  const dbPath = path.resolve(__dirname, 'knowledge.db');

  const app = await electron.launch({
    args: ['.'],
    cwd: appPath,
    env: { ...process.env, APP_DB: dbPath },
  });

  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);

  const nodes = page.locator('button.node');
  if (await nodes.count() >= 2) {
    await nodes.nth(0).click();
    await page.waitForTimeout(500);
    await nodes.nth(1).click({ modifiers: ['Shift'] });
    await page.waitForTimeout(500);

    const compareBtn = page.locator('button:has-text("비교")');
    await compareBtn.click();
    console.log('Clicked compare, waiting for AI explanation...');

    const start = Date.now();
    while (Date.now() - start < 90000) {
      await page.waitForTimeout(3000);
      const body = await page.innerText('body');
      if (!body.includes('설명을 만드는 중…')) {
        console.log('Comparison explanation ready!');
        break;
      }
    }

    await page.screenshot({ path: path.resolve(__dirname, '10_compare_view_completed.png') });
    console.log('Final compare view text:');
    console.log(await page.innerText('body'));
  }

  await app.close();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
