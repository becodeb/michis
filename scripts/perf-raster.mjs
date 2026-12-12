// Raster cost of playing a 9x9 level at DPR 3 (a phone's pixel density), from a Chromium trace. The Pi rasterises in software, so it
// cannot show GPU costs, but it does show what each frame asks the rasteriser to redraw (the field data: main thread idle,
// presentation delay 600 ms+, i.e. the raster/GPU pipeline was the bottleneck).
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/perf-raster.mjs
// Env: LEVEL (default 92, 9x9), RUNS (default 3, the median run is reported), OUT=file.json (save the result),
//      BEFORE=file.json (print the change against an earlier result), W/H/DPR (default 360x775 at 3), THEME=dark.
// Sequence: 20 X taps (one by one), 9 cats (the 9th wins), 3.5 s of win. Phases are cut with performance.mark (blink.user_timing).
// Reported per phase: RasterTask time summed over the worker threads, the number of raster tasks, main-thread Paint events and
// compositor layer updates. Raster time is wall time of tasks, so it only shows up on a busy phase.
import { writeFileSync, readFileSync } from 'node:fs';
import { chromium, BASE } from './lib.mjs';

const LEVEL = +(process.env.LEVEL || 92), RUNS = +(process.env.RUNS || 3);
const W = +(process.env.W || 360), H = +(process.env.H || 775), DPR = +(process.env.DPR || 3);
const CATS = [
  'devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'viz', 'blink.user_timing', 'gpu',
];
const sum = (a) => a.reduce((x, y) => x + y, 0);
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

async function once(browser) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: process.env.THEME || 'light' });
  await ctx.addInitScript((n) => { if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: n, best: {} }, install: { last: Date.now(), done: true } })); window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; }, LEVEL);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/home`); await page.waitForSelector('button'); await page.waitForTimeout(800);
  const lvl = await page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, LEVEL);
  await page.evaluate((n) => { location.hash = `#/play/${n}`; }, LEVEL);
  await page.waitForSelector('.board .cell'); await page.waitForFunction(() => document.querySelectorAll('.screen').length === 1); await page.waitForTimeout(2500); // idle time lets bitmaps get ready
  const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  const mark = (name) => page.evaluate((n) => performance.mark(n), name);
  const n = lvl.n;
  const sol = new Set(lvl.solution.map((c, r) => r * n + c));
  const empties = [];
  for (let i = 0; i < n * n && empties.length < 20; i += 3) if (!sol.has(i)) empties.push(i);
  for (let i = 1; i < n * n && empties.length < 20; i += 3) if (!sol.has(i) && !empties.includes(i)) empties.push(i);

  await browser.startTracing(page, { categories: CATS });
  await mark('p:x0');
  for (let k = 0; k < 20; k++) {
    const { x, y } = await at(empties[k]);
    await mark(`t:x${k}`);
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(450);
  }
  await mark('p:x1');
  for (let r = 0; r < n; r++) {
    const { x, y } = await at(r * n + lvl.solution[r]);
    await mark(`t:c${r}`);
    await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y);
    await page.waitForTimeout(r === n - 1 ? 50 : 750);
  }
  await mark('p:win0');
  await page.waitForTimeout(3500);
  await mark('p:win1');
  const buf = await browser.stopTracing();
  const lite = await page.evaluate(() => (window.__michisPerf || {}).lite);
  await ctx.close();

  const events = JSON.parse(buf.toString()).traceEvents;
  const marks = new Map();
  for (const e of events) if (e.name && /^[pt]:/.test(e.name) && (e.cat || '').includes('blink.user_timing')) marks.set(e.name, e.ts);
  const slice = (a, b) => {
    const lo = marks.get(a), hi = marks.get(b);
    const ev = events.filter((e) => e.ts >= lo && e.ts < hi);
    const raster = ev.filter((e) => e.name === 'RasterTask' && e.ph === 'X');
    return {
      rasterMs: sum(raster.map((e) => e.dur)) / 1000,
      rasterTasks: raster.length,
      paints: ev.filter((e) => e.name === 'Paint' && e.ph === 'X').length,
      layerUpdates: ev.filter((e) => e.name === 'UpdateLayer' || e.name === 'Layerize').length,
    };
  };
  const phases = { x: slice('p:x0', 'p:x1'), cats: slice('p:x1', 'p:win0'), win: slice('p:win0', 'p:win1') };
  // per tap: from the tap to the next one
  const tapWin = (name, next) => slice(name, next).rasterMs;
  const perX = []; for (let k = 0; k < 20; k++) perX.push(tapWin(`t:x${k}`, k < 19 ? `t:x${k + 1}` : 'p:x1'));
  const perCat = []; for (let r = 0; r < n - 1; r++) perCat.push(tapWin(`t:c${r}`, `t:c${r + 1}`));
  const total = { rasterMs: sum(Object.values(phases).map((p) => p.rasterMs)), rasterTasks: sum(Object.values(phases).map((p) => p.rasterTasks)), paints: sum(Object.values(phases).map((p) => p.paints)), layerUpdates: sum(Object.values(phases).map((p) => p.layerUpdates)) };
  return { lite, phases, total, perXMs: med(perX), perCatMs: med(perCat) };
}

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const runs = [];
try { for (let r = 1; r <= RUNS; r++) { const o = await once(browser); runs.push(o); console.log(`run ${r}: raster ${o.total.rasterMs.toFixed(0)} ms in ${o.total.rasterTasks} tasks | paints ${o.total.paints} | per X tap ${o.perXMs.toFixed(1)} ms, per cat tap ${o.perCatMs.toFixed(1)} ms | win ${o.phases.win.rasterMs.toFixed(0)} ms${o.lite ? ' | LIGHT MODE ON' : ''}`); } } finally { await browser.close(); }
const result = {
  level: LEVEL, viewport: [W, H], dpr: DPR, runs: runs.length,
  rasterMs: med(runs.map((r) => r.total.rasterMs)), rasterTasks: med(runs.map((r) => r.total.rasterTasks)), paints: med(runs.map((r) => r.total.paints)), layerUpdates: med(runs.map((r) => r.total.layerUpdates)),
  xMs: med(runs.map((r) => r.phases.x.rasterMs)), catsMs: med(runs.map((r) => r.phases.cats.rasterMs)), winMs: med(runs.map((r) => r.phases.win.rasterMs)),
  perXMs: med(runs.map((r) => r.perXMs)), perCatMs: med(runs.map((r) => r.perCatMs)),
};
console.log('median:', JSON.stringify(result));
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(result, null, 1));
if (process.env.BEFORE) {
  const b = JSON.parse(readFileSync(process.env.BEFORE, 'utf8'));
  const d = (k) => `${b[k].toFixed(1)} -> ${result[k].toFixed(1)} (${b[k] ? ((result[k] / b[k] - 1) * 100).toFixed(0) : 0}%)`;
  console.log(`vs before: raster total ${d('rasterMs')} | X phase ${d('xMs')} | cat phase ${d('catsMs')} | win ${d('winMs')} | per X tap ${d('perXMs')} | per cat tap ${d('perCatMs')} | tasks ${d('rasterTasks')} | paints ${d('paints')}`);
}
