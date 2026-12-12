// Screenshots for the two ambients (T31): the Settings sheet with the Ambiente switch (light and dark, both choices) and a Relax win.
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/shot-t31.mjs   ->  shots/t31-*.png
import { chromium, BASE, doubleTap, settled } from './lib.mjs';

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function open(theme, ambient) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript(([amb]) => {
    window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
    if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 9, best: {} }, settings: { ambient: amb }, install: { last: Date.now(), done: true } }));
  }, [ambient]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page };
}

for (const theme of ['light', 'dark']) {
  for (const ambient of ['epic', 'relax']) {
    const { ctx, page } = await open(theme, ambient);
    await page.goto(`${BASE}/${theme === 'dark' ? '?theme=dark' : ''}`);
    await page.waitForSelector('.home');
    await page.click('.gear');
    await page.waitForSelector('.sheet .seg[aria-label=Ambiente]');
    await page.waitForTimeout(700);
    await page.screenshot({ path: `shots/t31-settings-${ambient}-${theme}.png` });
    await ctx.close();
  }
}

{
  // a Relax win, a moment after the last cat (the calm burst, the soft ring, the lit regions), then the sheet
  const { ctx, page } = await open('light', 'relax');
  await page.goto(`${BASE}/`);
  await page.waitForSelector('.home');
  const found = await page.evaluate(async () => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(5); return { n: l.n, solution: l.solution }; });
  await page.evaluate(() => { location.hash = '#/play/5'; });
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress.next = 5; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/5'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  for (let r = 0; r < found.n; r++) { await doubleTap(page, r * found.n + found.solution[r]); await page.waitForTimeout(150); }
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'shots/t31-relax-win-a.png' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'shots/t31-relax-win-b.png' });
  await page.waitForSelector('.sheet .btn.primary', { timeout: 8000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'shots/t31-relax-win-sheet.png' });
  await ctx.close();
}
await browser.close();
console.log('errors', errors);
