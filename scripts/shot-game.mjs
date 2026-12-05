import { launch, BASE, cellCenter, tapCell } from './lib.mjs';
const { browser, page, errors } = await launch();
const pre = process.argv[2] || 'c001';
try {
  await page.goto(BASE + '/#/home');
  await page.evaluate(() => localStorage.clear());
  // unlock everything for screenshots
  await page.evaluate(async () => {
    const lv = (await (await fetch('levels/campaign.json')).json()).levels;
    const solved = {};
    lv.slice(0, 190).forEach((l) => { solved[l.id] = { ms: 60000, hints: l.id.endsWith('3') ? 1 : 0 }; });
    localStorage.setItem('michis.v1', JSON.stringify({ progress: { solved } }));
  });
  await page.reload();
  await page.evaluate((id) => { location.hash = '#/play/' + id; }, pre);
  await page.waitForSelector('.board'); await page.waitForTimeout(400);
  const n = await page.evaluate(() => +getComputedStyle(document.querySelector('.board')).getPropertyValue('--n'));
  const lvl = await page.evaluate(async (id) => (await (await fetch('levels/campaign.json')).json()).levels.find((l) => l.id === id), pre);
  // a few cats at the solution, a stitch drag, and a wrong cat for a violation
  const sol = lvl.solution;
  for (const r of [0, 2, 4]) { await tapCell(page, r * n + sol[r]); await tapCell(page, r * n + sol[r]); }
  // drag stitches across row 1
  const a = await cellCenter(page, 1 * n), b = await cellCenter(page, 1 * n + Math.min(n - 1, 3));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, a.y, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
  // violation: second cat in same column as first cat
  const c = (sol[0] + 2) % n;
  const wrong = (n - 1) * n + sol[0];
  await tapCell(page, wrong); await tapCell(page, wrong);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `shots/game-${pre}.png` });
  console.log('errors', errors);
} finally { await browser.close(); }
