// Screenshots of the kill-streak effects (mid-streak and ace), light and dark: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/shoot-streak.mjs
import { chromium, BASE } from './lib.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', colorScheme: scheme });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
  await page.goto(BASE + '/'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board'); await page.waitForTimeout(500);
  const { n, solution } = await page.evaluate(async () => { const l = await (await import(V('/js/levels.js'))).levelByNumber(1); return { n: l.n, solution: l.solution }; });
  const place = async (i) => {
    const c = await page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
    await page.mouse.click(c.x, c.y); await page.waitForTimeout(40); await page.mouse.click(c.x, c.y);
  };
  for (let r = 0; r < n - 1; r++) {
    await place(r * n + solution[r]);
    if (r === n - 2) { await page.waitForTimeout(110); await page.screenshot({ path: `shots/t21-mid-${scheme}.png` }); }
    else await page.waitForTimeout(700);
  }
  await page.waitForTimeout(900);
  await place((n - 1) * n + solution[n - 1]);
  await page.waitForTimeout(330); await page.screenshot({ path: `shots/t21-ace-${scheme}.png` });
  await ctx.close();
}
await browser.close();
