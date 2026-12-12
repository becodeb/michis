// Screenshots for the bitmap marks (T29): the same board drawn with bitmaps and with the old SVG (flags.bitmaps = false), light and
// dark, DPR 3 (and 2), settled and mid-animation, plus the win peak; prints how far the two drawings differ.
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/shot-t29.mjs   (writes shots/t29-*.png)
import { chromium, BASE } from './lib.mjs';
const LEVEL = +(process.env.LEVEL || 92);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
async function setup(theme, dpr, bitmaps) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 775 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
  await ctx.addInitScript((n) => { localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: n, best: {} }, install: { last: Date.now(), done: true }, settings: { theme: 'auto' } })); window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; }, LEVEL);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/home`); await page.waitForSelector('button'); await page.waitForTimeout(600);
  const lvl = await page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, LEVEL);
  await page.evaluate(async (b) => { const f = await import(V('/js/flags.js')); f.flags.bitmaps = b; }, bitmaps);
  await page.evaluate((n) => { location.hash = `#/play/${n}`; }, LEVEL);
  await page.waitForSelector('.board .cell'); await page.waitForFunction(() => document.querySelectorAll('.screen').length === 1);
  await page.waitForTimeout(bitmaps ? 3000 : 800);
  const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  return { ctx, page, lvl, at };
}
const dt = async (s, i) => { const { x, y } = await s.at(i); await s.page.touchscreen.tap(x, y); await s.page.touchscreen.tap(x, y); };
const tap = async (s, i) => { const { x, y } = await s.at(i); await s.page.touchscreen.tap(x, y); };
async function pngOf(page) { return (await page.locator('.quilt').screenshot()); }
for (const theme of ['light', 'dark']) {
  for (const dpr of [3, 2]) {
    const shots = {};
    for (const bitmaps of [true, false]) {
      const s = await setup(theme, dpr, bitmaps);
      const n = s.lvl.n, sol = s.lvl.solution;
      const sols = new Set(sol.map((c, r) => r * n + c));
      let k = 0; for (let i = 0; i < n * n && k < 14; i += 4) if (!sols.has(i)) { await tap(s, i); k++; await s.page.waitForTimeout(80); }
      for (let r = 0; r < 4; r++) { await dt(s, r * n + sol[r]); await s.page.waitForTimeout(150); }
      await s.page.waitForTimeout(1500);
      shots.settled = await pngOf(s.page);
      if (dpr === 3 && theme === 'light') {
        await dt(s, 4 * n + sol[4]); await s.page.waitForTimeout(60);
        await s.page.evaluate(() => document.getAnimations().forEach((a) => { try { a.pause(); a.currentTime = 110; } catch {} }));
        shots.drop = await pngOf(s.page);
        await s.page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
        await s.page.waitForTimeout(800);
        for (let r = 5; r < n; r++) { await dt(s, r * n + sol[r]); await s.page.waitForTimeout(200); }
        await s.page.waitForTimeout(550);
        shots.win = await s.page.screenshot();
      }
      const tag = bitmaps ? 'bitmap' : 'svg';
      const { writeFileSync } = await import('node:fs');
      for (const [name, buf] of Object.entries(shots)) if (buf) writeFileSync(`shots/t29-${theme}-dpr${dpr}-${name}-${tag}.png`, buf);
      await s.ctx.close();
    }
    // compare settled bitmap vs svg
    const cmp = await (async () => {
      const { readFileSync } = await import('node:fs');
      const a = readFileSync(`shots/t29-${theme}-dpr${dpr}-settled-bitmap.png`).toString('base64');
      const b = readFileSync(`shots/t29-${theme}-dpr${dpr}-settled-svg.png`).toString('base64');
      const page = await browser.newPage();
      const r = await page.evaluate(async ([a, b]) => {
        const load = (d) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = `data:image/png;base64,${d}`; });
        const [x, y] = await Promise.all([load(a), load(b)]);
        const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
        const p = px(x), q = px(y); let sum = 0, big = 0, n = 0;
        for (let i = 0; i < p.length; i += 4) { const d = (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3; sum += d; if (d > 24) big++; n++; }
        return { w: x.width, h: x.height, mean: sum / n, pctBig: (big / n) * 100 };
      }, [a, b]);
      await page.close();
      return r;
    })();
    console.log(`${theme} DPR ${dpr}: bitmap vs svg board ${cmp.w}x${cmp.h} mean diff ${cmp.mean.toFixed(2)}/255, ${cmp.pctBig.toFixed(2)}% of pixels off by >24`);
  }
}
await browser.close();
