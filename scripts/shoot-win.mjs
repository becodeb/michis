// Win sheet shot: solves a 6x6 level and captures the sheet. Usage: PW_DIR=/tmp/pw node scripts/shoot-win.mjs [skin]  (THEME=dark)
import { launch, BASE, doubleTap, settled } from './lib.mjs';
const skin = process.argv[2] || 'tricolor';
const theme = process.env.THEME || 'light';
const { browser, errors } = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
const page = await ctx.newPage();
page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
page.on('pageerror', (e) => errors.push(String(e)));
const q = theme === 'dark' ? '?theme=dark' : '';
try {
  await page.goto(`${BASE}/${q}`); await page.waitForSelector('.home');
  await page.evaluate((s) => localStorage.setItem('michis.v1', JSON.stringify(s)), { progress: { next: 900, best: {} }, skin, medals: [], streak: { cur: 1, best: 1, last: '' }, daily: {} });
  await page.goto(`${BASE}/${q}`); await page.waitForSelector(".home");
  const found = await page.evaluate(async () => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(5); return { num: 5, n: l.n, solution: l.solution }; });
  await page.goto(`${BASE}/${q}#/play/${found.num}`);
  await page.waitForSelector('.board .cell'); await settled(page);
  for (let r = 0; r < found.n; r++) { await doubleTap(page, r * found.n + found.solution[r]); await page.waitForTimeout(150); }
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `shots/cats-win-${skin}-${theme}.png` });
  console.log('errors', errors);
} finally { await browser.close(); }
