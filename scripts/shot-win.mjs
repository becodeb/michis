// Captures the win celebration mid-flight and the chapter-unlock sheet.
import { launch, BASE, tapCell, doubleTap, settled } from './lib.mjs';
const { browser, page, errors } = await launch();
try {
  await page.goto(BASE + '/');
  await page.evaluate(async () => {
    const lv = (await (await fetch(V('/levels/campaign.json'))).json()).levels;
    const solved = {}; lv.slice(0, 19).forEach((l) => { solved[l.id] = { ms: 50000, hints: 0 }; });
    localStorage.setItem('michis.v1', JSON.stringify({ progress: { solved } }));
  });
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/c020'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const lvl = await page.evaluate(async () => (await (await fetch(V('/levels/campaign.json'))).json()).levels[19]);
  const n = lvl.n;
  for (let r = 0; r < n; r++) { const i = r * n + lvl.solution[r]; await doubleTap(page, i); }
  // an extra stitch dance: last cat now
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'shots/w-drop.png' });
  await page.waitForTimeout(200);
  await page.waitForTimeout(700); await page.screenshot({ path: 'shots/w-mid.png' });
  await page.waitForSelector('.sheet h2'); await page.waitForTimeout(600); await page.screenshot({ path: 'shots/w-unlock.png' });
  console.log('errors', errors);
} finally { await browser.close(); }
