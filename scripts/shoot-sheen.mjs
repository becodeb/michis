// Screenshot of the release sheen sweeping a completed row: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/shoot-sheen.mjs
import { chromium, BASE } from './lib.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
for (const scheme of ['light', 'dark']) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', colorScheme: scheme })).newPage();
  await page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
  await page.goto(BASE + '/'); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board'); await page.waitForTimeout(500);
  const { n, solution } = await page.evaluate(async () => { const l = await (await import(V('/js/levels.js'))).levelByNumber(1); return { n: l.n, solution: l.solution }; });
  const xy = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  const row = 2; // row 2 has no region that closes early in level 1
  const cells = Array.from({ length: n }, (_, k) => row * n + k).filter((i) => i !== row * n + solution[row]);
  for (const [j, i] of cells.entries()) {
    const c = await xy(i); await page.mouse.click(c.x, c.y);
    if (j < cells.length - 1) await page.waitForTimeout(450);
  }
  await page.waitForTimeout(320 + 120); // the check waits out the double-tap window, then the sheen sweeps
  await page.screenshot({ path: `shots/t22-sheen-${scheme}.png` });
  await page.close();
}
await browser.close();
