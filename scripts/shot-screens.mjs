// Screenshots of the non-board screens against the local server (friends need the API).
import { launch, BASE } from './lib.mjs';
const { browser, page, errors } = await launch();
const shot = (n) => page.screenshot({ path: `shots/${n}.png` });
try {
  await page.goto(BASE + '/');
  await page.evaluate(async () => {
    localStorage.clear();
    const lv = (await (await fetch(V('/levels/campaign.json'))).json()).levels;
    const solved = {}; lv.slice(0, 27).forEach((l, i) => { solved[l.id] = { ms: 45000 + i * 1000, hints: i % 4 === 3 ? 1 : 0 }; });
    localStorage.setItem('michis.v1', JSON.stringify({ progress: { solved }, daily: { '2026-12-04': { ms: 80000, hints: 0 }, '2026-12-05': { ms: 90000, hints: 0 } } }));
  });
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(400); await shot('s-home');
  await page.click('.nap'); await page.waitForTimeout(300); await shot('s-home-awake');
  await page.click('.gear'); await page.waitForTimeout(500); await shot('s-settings');
  await page.mouse.click(200, 60); await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/chapters'; }); await page.waitForTimeout(600); await shot('s-chapters');
  await page.evaluate(() => { location.hash = '#/collection'; }); await page.waitForTimeout(500); await shot('s-collection');
  await page.evaluate(() => { location.hash = '#/friends'; }); await page.waitForTimeout(500); await shot('s-friends-name');
  await page.fill('.text-input', 'Ezequiel'); await page.click('text=Seguir'); await page.waitForTimeout(800); await shot('s-friends-empty');
  await page.click('text=Crear grupo'); await page.waitForTimeout(500);
  await page.fill('.sheet .text-input', 'Los michis'); await page.click('.sheet .btn.primary'); await page.waitForTimeout(1200); await shot('s-group');
  await page.click('.tabs button:nth-child(2)'); await page.waitForTimeout(300); await shot('s-group-levels');
  await page.evaluate(() => { location.hash = '#/daily'; }); await page.waitForTimeout(600); await shot('s-daily');
  await page.goto(BASE + '/?reto=c005&t=83000&de=Ana'); await page.waitForTimeout(900); await shot('s-challenge');
  console.log('errors', errors);
} finally { await browser.close(); }
