// Freezes the X draw animation mid-flight to confirm the lifted shadow, and after settling.
import { launch, BASE, tapCell, settled, cellCenter } from './lib.mjs';
const { browser, page, errors } = await launch();
try {
  await page.goto(BASE + '/'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { location.hash = '#/play/c001'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const c = await cellCenter(page, 7);
  const clip = { x: c.x - 70, y: c.y - 70, width: 140, height: 140 };
  await tapCell(page, 7);
  await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), 80);
  await page.screenshot({ path: 'shots/x-drawing.png', clip });
  await page.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t; }), 150);
  await page.screenshot({ path: 'shots/x-lifted.png', clip });
  await page.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t; }), 360);
  await page.screenshot({ path: 'shots/x-settled.png', clip });
  console.log('errors', errors);
} finally { await browser.close(); }
