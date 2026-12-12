// Screenshots of a board full of crosses and cats (light and dark) and of a cross frozen mid-drawing: shots/t27-*.png
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/shot-marks.mjs
import { mkdirSync } from 'node:fs';
import { chromium, BASE } from './lib.mjs';
const LEVEL = +(process.env.LEVEL || 400);
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript(({ n, theme }) => { localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: n, best: {} }, install: { last: Date.now(), done: true }, settings: { sound: false, haptics: false, autoX: false, showTimer: true, theme } })); window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; }, { n: LEVEL, theme });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/play/${LEVEL}`); await page.waitForSelector('.cell'); await page.waitForTimeout(1200);
  const n = await page.evaluate(() => Math.sqrt(document.querySelectorAll('.cell').length));
  const sol = await page.evaluate(async (l) => (await (await import(V('/js/levels.js'))).levelByNumber(l)).solution, LEVEL);
  const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
  // a few cats (double tap) on the solution cells of the first rows, crosses on most other cells of those rows
  for (let r = 0; r < 4; r++) { const [x, y] = await at(r * n + sol[r]); await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); await page.waitForTimeout(120); }
  for (let i = 0; i < n * n; i++) { if (Math.floor(i / n) < 4 && i % n === sol[Math.floor(i / n)]) continue; if (i % 3 === 1 || Math.floor(i / n) >= 6) { const [x, y] = await at(i); await page.touchscreen.tap(x, y); await page.waitForTimeout(40); } }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `shots/t27-board-${theme}.png` });
  if (theme === 'light') {
    // one more cross, frozen at 60 ms, 150 ms and 260 ms of its drawing-in (the animations are paused and set to a time)
    const free = await page.evaluate(() => [...document.querySelectorAll('.cell')].findIndex((c) => !c.querySelector('.st, .cat')));
    for (const t of [60, 150, 260]) {
      const [x, y] = await at(free);
      await page.touchscreen.tap(x, y);
      await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), t);
      const r = await page.evaluate((i) => { const b = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: b.left - 14, y: b.top - 14, width: b.width + 28, height: b.height + 28 }; }, free);
      await page.screenshot({ path: `shots/t27-mid-${t}.png`, clip: r });
      await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
      await page.waitForTimeout(700);
      await page.touchscreen.tap(x, y); await page.waitForTimeout(500); // take it away again for the next frame
    }
  }
  await ctx.close();
}
await browser.close();
