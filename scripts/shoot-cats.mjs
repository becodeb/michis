// Real-game shots with the sticker cats: 6x6 and 10x10 boards mid-game (one worried cat), home, collection.
// Usage: PW_DIR=/tmp/pw node scripts/shoot-cats.mjs [skin]   (THEME=dark for the dark theme)
import { launch, BASE, doubleTap, settled } from './lib.mjs';
const skin = process.argv[2] || 'naranja';
const theme = process.env.THEME || 'light';
const { browser, errors } = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DSF || 3), isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
const page = await ctx.newPage();
page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
page.on('pageerror', (e) => errors.push(String(e)));
const tag = `${skin}-${theme}`;
const shot = (n, o = {}) => page.screenshot({ path: `shots/cats-${n}-${tag}.png`, ...o });
const q = theme === 'dark' ? '?theme=dark' : '';
try {
  await page.goto(`${BASE}/${q}`); await page.waitForSelector('.home');
    const state = { progress: { next: 900, best: {} }, skin, medals: [], streak: { cur: 1, best: 1, last: '' }, daily: {} };
  await page.evaluate((s) => localStorage.setItem('michis.v1', JSON.stringify(s)), state);
  await page.goto(`${BASE}/${q}`); await page.waitForSelector('.home'); await page.waitForTimeout(500);
  await shot('home');
  for (const size of [6, 10]) {
    const found = await page.evaluate(async (size) => {
      const m = await import(V('/js/levels.js'));
      for (let num = 1; num < 900; num++) { const l = await m.levelByNumber(num); if (l.n === size) return { num, n: l.n, solution: l.solution }; }
      return null;
    }, size);
    await page.goto(`${BASE}/${q}#/play/${found.num}`);
    await page.waitForSelector('.board .cell'); await settled(page);
    const lvl = found;
    const rows = size === 6 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6];
    for (const r of rows) { await doubleTap(page, r * size + lvl.solution[r]); await page.waitForTimeout(120); }
    // a wrong cat in the last row: same column as row 0's cat -> a worried one
    await doubleTap(page, (size - 1) * size + lvl.solution[0]); await page.waitForTimeout(900);
    await shot(`board${size}`);
    const b = await page.$('.board');
    await b.screenshot({ path: `shots/cats-board${size}-zoom-${tag}.png`, scale: 'device' });
  }
  await page.goto(`${BASE}/${q}#/collection`); await page.waitForTimeout(900);
  await shot('collection');
  console.log('errors', errors);
} finally { await browser.close(); }
