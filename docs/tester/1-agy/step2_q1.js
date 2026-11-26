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
  await page.waitForTimeout(1000);

  // 1. 생활 속 궁금한 것 하나를 물어 답을 받아 지식으로 남겨 본다.
  console.log('Typing question 1...');
  const input = page.locator('input[placeholder="무엇이 궁금한가요?"]');
  await input.fill('몬스테라 물은 얼마나 자주 줘요?');
  await page.screenshot({ path: path.resolve(__dirname, '02_typed_question1.png') });

  console.log('Submitting question 1...');
  await page.keyboard.press('Enter');

  // Take screenshot right after submission
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.resolve(__dirname, '03_after_submit_question1.png') });
  console.log('Body text after submit:');
  console.log(await page.innerText('body'));

  // Wait for AI response (up to 90 seconds)
  console.log('Waiting for AI response...');
  const startTime = Date.now();
  let received = false;
  while (Date.now() - startTime < 95000) {
    await page.waitForTimeout(3000);
    const body = await page.innerText('body');
    // Check if response arrived or status changed
    if (!body.includes('답변을 생성하고 있습니다') && !body.includes('답변 생성 중') && !body.includes('생각 중') && body.length > 200) {
      console.log('Response seems ready! Elapsed:', (Date.now() - startTime) / 1000, 's');
      received = true;
      break;
    }
  }

  await page.screenshot({ path: path.resolve(__dirname, '04_response_question1.png') });
  console.log('Current body text:');
  console.log(await page.innerText('body'));

  const interactive = await page.$$eval('button, input, textarea, a, [role="button"]', els =>
    els.map(el => ({
      tag: el.tagName,
      type: el.type,
      placeholder: el.placeholder,
      text: el.innerText || el.value,
      className: el.className,
      visible: el.offsetParent !== null,
    }))
  );
  console.log('Interactive elements after response:', JSON.stringify(interactive, null, 2));

  await app.close();
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
