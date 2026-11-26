const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');

async function waitBodyTextNot(page, badText, timeout = 95000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    await page.waitForTimeout(2000);
    const body = await page.innerText('body');
    if (!body.includes(badText)) {
      return body;
    }
  }
  throw new Error(`Timeout waiting for body text to not include: ${badText}`);
}

async function run() {
  const appPath = path.resolve(__dirname, '../../..');
  const dbPath = path.resolve(__dirname, 'knowledge.db');

  // Launch app with existing db (which already has the 2 saved items from Phase 1 & 2!)
  console.log('--- Launch app with existing DB ---');
  let app = await electron.launch({
    args: ['.'],
    cwd: appPath,
    env: { ...process.env, APP_DB: dbPath },
  });

  let page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);

  // [Task 3] Open knowledge from map
  console.log('--- Phase 3: Open knowledge from map ---');
  const nodes = page.locator('button.node');
  const nodeCount = await nodes.count();
  console.log('button.node count:', nodeCount);

  if (nodeCount > 0) {
    console.log('Clicking node 0...');
    await nodes.nth(0).click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.resolve(__dirname, '09_open_knowledge_1.png') });

    if (nodeCount > 1) {
      console.log('Clicking node 1...');
      await nodes.nth(1).click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.resolve(__dirname, '09_open_knowledge_2.png') });
    }
  }

  // [Task 4] Compare two knowledges
  console.log('--- Phase 4: Compare two knowledges ---');
  // UI says: "Shift+클릭으로 2개 고르기"
  if (nodeCount >= 2) {
    console.log('Clicking first node normally...');
    await nodes.nth(0).click();
    await page.waitForTimeout(500);

    console.log('Shift-clicking second node...');
    await nodes.nth(1).click({ modifiers: ['Shift'] });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.resolve(__dirname, '10_nodes_selected_for_compare.png') });

    // Check compare button
    const compareBtn = page.locator('button:has-text("비교")');
    if (await compareBtn.count() > 0) {
      console.log('Clicking compare button...');
      await compareBtn.first().click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.resolve(__dirname, '10_compare_view.png') });
      console.log('Compare view body:');
      console.log(await page.innerText('body'));
    }
  }

  // [Task 5] Restart App & verify persistence
  console.log('--- Phase 5: Restart App ---');
  await app.close();
  await new Promise(r => setTimeout(r, 2000));

  console.log('Relaunching app with same APP_DB...');
  app = await electron.launch({
    args: ['.'],
    cwd: appPath,
    env: { ...process.env, APP_DB: dbPath },
  });
  page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, '11_restarted_screen.png') });
  const restartedBody = await page.innerText('body');
  console.log('Restarted body text:');
  console.log(restartedBody);

  // [Edge Cases / Free exploration]
  console.log('--- Phase 6: Edge cases & exploratory testing ---');

  // 1) Empty input
  console.log('Edge case 1: Empty input submission');
  const inputField = page.locator('input[placeholder="무엇이 궁금한가요?"]');
  await inputField.fill('');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.resolve(__dirname, '12_empty_input.png') });

  // Space-only input
  console.log('Edge case 1b: Space-only input submission');
  await inputField.fill('     ');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.resolve(__dirname, '13_space_input.png') });

  // 2) Very long input
  console.log('Edge case 2: Very long input');
  const longText = '몬스테라 '.repeat(100);
  await inputField.fill(longText);
  await page.screenshot({ path: path.resolve(__dirname, '14_long_input.png') });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, '15_after_long_input_submit.png') });

  // 3) Narrow window
  console.log('Edge case 3: Narrow window (400x600)');
  await page.setViewportSize({ width: 400, height: 600 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.resolve(__dirname, '16_narrow_window.png') });

  // Restore window size
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.waitForTimeout(1000);

  // 4) Continuous clicking / Rapid clicks
  console.log('Edge case 4: Continuous / rapid clicking');
  const sendBtn = page.locator('button.send, button[type="submit"]').last();
  if (await sendBtn.count() > 0) {
    await sendBtn.click({ clickCount: 5 });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.resolve(__dirname, '17_rapid_clicks.png') });
  }

  // 5) Non-sensical / weird query
  console.log('Edge case 5: Nonsensical query');
  await inputField.fill('asdf!@#$$%^&*()_+12345');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, '18_weird_input.png') });

  console.log('All steps completed successfully!');
  await app.close();
}

run().catch(err => {
  console.error('Test script failed:', err);
  process.exit(1);
});
