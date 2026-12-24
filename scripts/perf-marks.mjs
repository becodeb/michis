// Cost of a tap as the board fills up, and what a settled cross is made of.
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/perf-marks.mjs
// Env: TELE=1 (field telemetry on), LEVEL (default 400, 10x10), RATE (CPU throttle, default 4), ROUNDS (default 4), PER (taps per round, default 20),
//      RUNS (default 1), CSS (extra style injected, for experiments), TRACE=file (trace of the last round), GPU=1, QUILT=1 (the quilt look on).
// Prints, per round, the main-thread task time of a tap (median/max, 450 ms window) and the frame times, then idle cost
// with N crosses. Exits 1 when a settled cross is not ONE element with no transform/opacity/filter, or when something keeps
// animating on an idle board.
import { chromium, BASE } from './lib.mjs';
const LEVEL = +(process.env.LEVEL || 400), RATE = +(process.env.RATE || 4), ROUNDS = +(process.env.ROUNDS || 4), PER = +(process.env.PER || 20), RUNS = +(process.env.RUNS || 1);
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', ...(process.env.GPU ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--disable-gpu'])];
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args });
for (let run = 1; run <= RUNS; run++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(([n, quilt]) => { if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: n, best: {} }, install: { last: Date.now(), done: true }, ...(quilt ? { looks: { found: ['colcha'], board: 'colcha' } } : {}) })); }, [LEVEL, !!process.env.QUILT]);
  if (process.env.TELE) await ctx.addInitScript(() => localStorage.setItem('michis.perf.force', '1')); // TELE=1: field telemetry on, to measure its cost
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(`${BASE}/#/play/${LEVEL}`); await page.waitForSelector('.cell'); await page.waitForTimeout(1500);
  if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const n = await page.evaluate(() => Math.sqrt(document.querySelectorAll('.cell').length));
  const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const idle = async (label) => {
    await page.waitForTimeout(1200);
    const a = await m();
    const g = await page.evaluate(() => new Promise((res) => { const gs = []; let l = performance.now(); const f = (t) => { gs.push(t - l); l = t; if (gs.length < 90) requestAnimationFrame(f); else res(gs); }; requestAnimationFrame(f); }));
    const z = await m(); g.sort((x, y) => x - y);
    const info = await page.evaluate(() => ({ anims: document.getAnimations().length, nodes: document.getElementsByTagName('*').length, xs: document.querySelectorAll('.cell .st').length }));
    console.log(`  ${label.padEnd(8)} idle 1.5s: task ${Math.round((z.TaskDuration - a.TaskDuration) * 1000)}ms layout#${z.LayoutCount - a.LayoutCount} | frames p95 ${pct(g, 0.95).toFixed(0)} | anims ${info.anims} nodes ${info.nodes} crosses ${info.xs}`);
    return info;
  };
  console.log(`run ${run} n=${n} rate=${RATE}x`);
  await idle('0 X');
  let placed = 0;
  for (let round = 0; round < ROUNDS; round++) {
    if (process.env.TRACE && round === ROUNDS - 1) await browser.startTracing(page, { path: process.env.TRACE, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'blink'] });
    const costs = []; const gaps = [];
    for (let k = 0; k < PER; k++) {
      const [x, y] = await at((round * PER + k) % (n * n));
      await page.evaluate(() => { window.__g = []; let l = performance.now(); window.__stop = false; const f = (t) => { window.__g.push(t - l); l = t; if (!window.__stop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
      const a = await m();
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(450);
      const z = await m();
      costs.push(Math.round((z.TaskDuration - a.TaskDuration) * 1000));
      gaps.push(...await page.evaluate(() => { window.__stop = true; return window.__g; }));
      placed++;
    }
    if (process.env.TRACE && round === ROUNDS - 1) await browser.stopTracing();
    gaps.sort((x, y) => x - y); costs.sort((x, y) => x - y);
    console.log(`  taps ${String(placed - PER).padStart(3)}-${String(placed).padStart(3)} X: task median ${costs[PER >> 1]}ms max ${costs[PER - 1]} | frames p95 ${pct(gaps, 0.95).toFixed(0)} max ${gaps[gaps.length - 1].toFixed(0)}`);
    await idle(`${placed} X`);
  }
  // a settled cross: ONE element, nothing animating, no transform/opacity/filter/will-change of its own
  await page.waitForTimeout(800);
  const s = await page.evaluate(() => {
    const xs = [...document.querySelectorAll('.cell .st:not(.leaving)')];
    const offenders = xs.filter((el) => {
      const c = getComputedStyle(el);
      return el.children.length || c.transform !== 'none' || c.opacity !== '1' || c.filter !== 'none' || c.willChange !== 'auto' || c.rotate !== 'none' || c.translate !== 'none' || c.scale !== 'none';
    }).length;
    const animating = document.getAnimations().filter((a) => a.playState === 'running').length;
    const marked = [...document.querySelectorAll('.board *')].filter((el) => !el.classList.contains('cell') && !el.classList.contains('st') && !el.classList.contains('cat') && !el.closest('.cat')).length;
    return { count: xs.length, offenders, animating, marked, nodesPerCross: xs.length ? (document.querySelectorAll('.board *').length - document.querySelectorAll('.board .cell').length) / xs.length : 0 };
  });
  check('every settled cross is one element without transform/opacity/filter/will-change', s.count > 0 && s.offenders === 0, `${s.count} crosses, ${s.offenders} offenders, ${s.nodesPerCross.toFixed(2)} nodes per cross`);
  check('nothing animates on a settled board', s.animating === 0, `${s.animating} running`);
  const all = await page.evaluate(() => document.getAnimations().length);
  check('no animation object is left on the page (not even a finished one holding its end state)', all === 0, `${all} left`);
  console.log('  light mode:', JSON.stringify(await page.evaluate(() => window.__michisPerf)));
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
