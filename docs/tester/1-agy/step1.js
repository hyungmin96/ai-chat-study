const { _electron: electron } = require('playwright');
const path = require('path');

async function run() {
  const appPath = path.resolve(__dirname, '../../..');
  const dbPath = path.resolve(__dirname, 'knowledge.db');

  console.log('Launching app...', { appPath, dbPath });
  const app = await electron.launch({
    args: ['.'],
    cwd: appPath,
    env: {
      ...process.env,
      APP_DB: dbPath,
    },
  });

  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);

  const title = await page.title();
  console.log('Window title:', title);

  await page.screenshot({ path: path.resolve(__dirname, '01_initial_screen.png') });

  // Get visible text and interactive elements
  const bodyText = await page.innerText('body');
  console.log('--- Initial Body Text ---');
  console.log(bodyText);
  console.log('-------------------------');

  const buttons = await page.$$eval('button, input, textarea, a', els =>
    els.map(el => ({
      tag: el.tagName,
      type: el.type,
      placeholder: el.placeholder,
      text: el.innerText || el.value,
      visible: el.offsetParent !== null,
    }))
  );
  console.log('Interactive elements:', JSON.stringify(buttons, null, 2));

  await app.close();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
