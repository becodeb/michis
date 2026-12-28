// What drawing the marks and cats costs when the board changes size from one level to the next (the case that stuttered on a Galaxy S20+).
// Usage: BASE=http://localhost:3000 PW_DIR=~/.cache/michis-pw node scripts/perf-sizes.mjs
// Env: LEVELS (default 21,22,38,41,66,71,21,66: sizes read from the packs), RATE (CPU throttle, default 6), LOADS (page loads of the same phone, default 2).
// Per level: pictures drawn from their SVG (Image.decode calls) and the long tasks of its first 3 s with a few crosses and cats going in.
import { chromium, BASE } from './lib.mjs';

const LEVELS = (process.env.LEVELS || '21,22,38,41,66,71,21,66').split(',').map(Number);
const RATE = +(process.env.RATE || 6);
const LOADS = +(process.env.LOADS || 2);
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 900, best: {} }, install: { last: Date.now(), done: true } }));
    window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
    window.__drawn = 0; window.__long = [];
    const real = Image.prototype.decode;
    Image.prototype.decode = function decode() { window.__drawn++; return real.call(this); };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] });
  });
  for (let load = 1; load <= LOADS; load++) {
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    const take = () => page.evaluate(() => { const o = { drawn: window.__drawn, long: window.__long }; window.__drawn = 0; window.__long = []; return o; });
    const show = (name, o) => console.log(`load ${load} ${name.padEnd(16)} drawn ${String(o.drawn).padStart(3)} | long tasks ${String(o.long.length).padStart(2)}, total ${String(o.long.reduce((a, b) => a + b, 0)).padStart(5)} ms, worst ${Math.max(0, ...o.long)} ms`);
    await page.goto(`${BASE}/#/home`); await page.waitForSelector('button'); await page.waitForTimeout(4000);
    show('home', await take());
    const sum = { drawn: 0, long: [] };
    for (const num of LEVELS) {
      const lvl = await page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, num);
      await take();
      await page.evaluate((n) => { location.hash = `#/play/${n}`; }, num);
      await page.waitForFunction((k) => document.querySelectorAll('.screen').length === 1 && document.querySelectorAll('.board .cell').length === k, lvl.n * lvl.n);
      const spots = await page.evaluate(() => [...document.querySelectorAll('.cell')].map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
      const t0 = Date.now();
      for (let r = 0; r < 3; r++) { const i = r * lvl.n + ((lvl.solution[r] + 2) % lvl.n); await page.touchscreen.tap(...spots[i]); await page.waitForTimeout(350); }
      for (let r = 0; r < 2; r++) { const i = r * lvl.n + lvl.solution[r]; await page.touchscreen.tap(...spots[i]); await page.touchscreen.tap(...spots[i]); await page.waitForTimeout(350); }
      await page.waitForTimeout(Math.max(0, 5000 - (Date.now() - t0)));
      const o = await take();
      show(`level ${num} (${lvl.n}x${lvl.n})`, o);
      sum.drawn += o.drawn; sum.long.push(...o.long);
      await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForTimeout(600);
      await page.evaluate((n) => { const d = JSON.parse(localStorage.getItem('michis.v1')); delete d.boards; localStorage.setItem('michis.v1', JSON.stringify(d)); }, num);
    }
    show('ALL LEVELS', sum);
    await page.close();
  }
} finally { await browser.close(); }
