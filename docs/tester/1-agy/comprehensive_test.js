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

  // Remove existing test db if clean start desired or keep it?
  // Let's remove db if we want a clean 1-5 test run from start!
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }

  console.log('--- Phase 1: Launch app fresh ---');
  let app = await electron.launch({
    args: ['.'],
    cwd: appPath,
    env: { ...process.env, APP_DB: dbPath },
  });

  let page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(1500);

  // [Task 1] First Screen & First Question
  await page.screenshot({ path: path.resolve(__dirname, '01_initial_screen.png') });
  console.log('Saved 01_initial_screen.png');

  console.log('Submitting Question 1: "몬스테라 물은 얼마나 자주 줘요?"');
  const input1 = page.locator('input[placeholder="무엇이 궁금한가요?"]');
  await input1.fill('몬스테라 물은 얼마나 자주 줘요?');
  await page.screenshot({ path: path.resolve(__dirname, '02_typed_question1.png') });
  await page.keyboard.press('Enter');

  // Wait for AI response
  console.log('Waiting for AI response 1...');
  await waitBodyTextNot(page, '답을 기다리는 중…', 95000);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.resolve(__dirname, '03_q1_response.png') });

  // Click Save button
  console.log('Clicking Save for Question 1...');
  const saveBtn1 = page.locator('button:has-text("저장")').first();
  await saveBtn1.click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, '04_after_save_q1_map.png') });
  console.log('Map after save 1:');
  console.log(await page.innerText('body'));

  // [Task 2] Question 2 with related topic & different situation
  console.log('--- Phase 2: Question 2 related topic with situation ---');
  const input2 = page.locator('input[placeholder="무엇이 궁금한가요?"]');
  await input2.fill('겨울철 온돌 난방 튼 건조한 아파트 거실에서는 몬스테라 물을 어떻게 줘야 하나요?');
  await page.screenshot({ path: path.resolve(__dirname, '05_typed_question2.png') });
  await page.keyboard.press('Enter');

  console.log('Waiting for AI response 2...');
  await waitBodyTextNot(page, '답을 기다리는 중…', 95000);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.resolve(__dirname, '06_q2_response.png') });

  // Inspect save modal / attach options
  console.log('Checking attach target options...');
  const attachBtn = page.locator('.cb-btn, button:has-text("새 주제"), button:has-text("붙일 곳")');
  console.log('Attach buttons count:', await attachBtn.count());
  for (let i = 0; i < await attachBtn.count(); i++) {
    console.log(`Attach button [${i}]:`, await attachBtn.nth(i).innerText());
  }

  // If there's an option to attach to previous knowledge/topic
  const targetTopic = page.locator('text=새 주제');
  if (await targetTopic.count() > 0) {
    await targetTopic.first().click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.resolve(__dirname, '07_attach_options.png') });
    console.log('Attach options dropdown/menu text:', await page.innerText('body'));
    // Select first existing topic if available
    const option = page.locator('li, [role="option"], .menu-item, button:has-text("몬스테라")');
    if (await option.count() > 0) {
      console.log('Found option to attach, clicking...');
      await option.first().click();
    }
  }

  const saveBtn2 = page.locator('button:has-text("저장")').first();
  await saveBtn2.click();
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, '08_after_save_q2_map.png') });

  // [Task 3] Open knowledge from map
  console.log('--- Phase 3: Open knowledge from map ---');
  // Look for nodes or list items in the map
  const mapNodes = page.locator('.node, [data-id], .card, svg text, .knowledge-item, .topic');
  console.log('Map nodes count:', await mapNodes.count());
  
  // Let's inspect all clickable nodes/elements in the map/canvas/view
  const allClickable = await page.$$eval('*', els => {
    return els
      .filter(el => (el.className && typeof el.className === 'string' && (el.className.includes('node') || el.className.includes('card') || el.className.includes('item') || el.className.includes('topic'))) || el.tagName === 'circle' || el.tagName === 'rect' || el.tagName === 'text')
      .map(el => ({ tag: el.tagName, class: el.className, text: el.innerText || el.textContent }))
      .slice(0, 30);
  });
  console.log('Potential map elements:', JSON.stringify(allClickable, null, 2));

  // Try clicking on a node or text
  const monsteraNode = page.locator('text=몬스테라').first();
  if (await monsteraNode.count() > 0) {
    console.log('Clicking on 몬스테라 node/text...');
    await monsteraNode.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.resolve(__dirname, '09_open_knowledge_detail.png') });
  }

  // [Task 4] Compare two knowledges
  console.log('--- Phase 4: Compare two knowledges ---');
  // Check if there is a compare button or UI
  console.log('Current body text on detail/map:');
  console.log(await page.innerText('body'));

  const compareBtn = page.locator('button:has-text("비교"), [title*="비교"], text=비교');
  if (await compareBtn.count() > 0) {
    console.log('Found compare button/text, clicking...');
    await compareBtn.first().click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.resolve(__dirname, '10_compare_view.png') });
  } else {
    console.log('No direct "비교" button visible, checking available buttons...');
    const allBtns = await page.$$eval('button', els => els.map(e => e.innerText));
    console.log('All buttons:', allBtns);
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
  await inputField.fill('     ');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.resolve(__dirname, '13_space_input.png') });

  // 2) Very long input
  console.log('Edge case 2: Very long input');
  const longText = '몬스테라'.repeat(100);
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

  console.log('All steps completed!');
  await app.close();
}

run().catch(err => {
  console.error('Test script failed:', err);
  process.exit(1);
});
