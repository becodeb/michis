// Frame times around the winning cat. Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/perf-win.mjs
// Env: AMBIENT=epic|relax (default epic), TELE=1 (field telemetry on), LEVEL (default 400), RATE (CPU throttle, default 4), RUNS (default 2), GPU=1 (allow the GPU), SHOT=prefix (screenshot at the peak).
import { chromium, BASE } from './lib.mjs';
const LEVEL = +(process.env.LEVEL || 400), RATE = +(process.env.RATE || 4), RUNS = +(process.env.RUNS || 2);
const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', ...(process.env.GPU ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--disable-gpu'])];
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];

async function once(browser, run) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 900, best: {} }, install: { last: Date.now(), done: true } })); window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
  if (process.env.AMBIENT) await ctx.addInitScript((a) => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.settings = { ...(d.settings || {}), ambient: a }; localStorage.setItem('michis.v1', JSON.stringify(d)); }, process.env.AMBIENT); // AMBIENT=relax|epic
  if (process.env.TELE) await ctx.addInitScript(() => localStorage.setItem('michis.perf.force', '1')); // TELE=1: field telemetry on, to measure its cost
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(`${BASE}/#/home`); await page.waitForSelector('button'); await page.waitForTimeout(800);
  const lvl = await page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, LEVEL);
  await page.evaluate((n) => { location.hash = `#/play/${n}`; }, LEVEL);
  if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
  await page.waitForSelector('.board .cell'); await page.waitForFunction(() => document.querySelectorAll('.screen').length === 1); await page.waitForTimeout(600);
  const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  const dt = async (i) => { const { x, y } = await at(i); await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); };
  for (let r = 0; r < lvl.n - 1; r++) { await dt(r * lvl.n + lvl.solution[r]); await page.waitForTimeout(200); }
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__f = []; window.__lt = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime - window.__t0, e.duration]); }).observe({ entryTypes: ['longtask'] });
    let last = performance.now(); const f = (t) => { window.__f.push([t - window.__t0, t - last]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const a = await m();
  await page.evaluate(() => { window.__t0 = performance.now(); });
  if (process.env.TRACE) await browser.startTracing(page, { path: process.env.TRACE, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'blink'] });
  const last = lvl.n - 1;
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  if (!process.env.IDLE) await dt(last * lvl.n + lvl.solution[last]);
  if (process.env.SHOT) { await page.waitForTimeout(600); await page.screenshot({ path: `shots/${process.env.SHOT}-a.png` }); await page.waitForTimeout(650); await page.screenshot({ path: `shots/${process.env.SHOT}-b.png` }); await page.waitForTimeout(1750); } else await page.waitForTimeout(3000);
  const z = await m();
  if (process.env.PROFILE) {
    const { profile } = await cdp.send('Profiler.stop'); const self = new Map(); const dts = profile.timeDeltas; const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    profile.samples.forEach((id, i) => { const c = byId.get(id).callFrame; const k = `${c.functionName || '(anon)'} ${c.url.split('/').pop()}:${c.lineNumber}`; self.set(k, (self.get(k) || 0) + (dts[i] || 0) / 1000); });
    console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0).padStart(5)} ms  ${k}`).join('\n'));
  }
  if (process.env.TRACE) await browser.stopTracing();
  const { f, lt } = await page.evaluate(() => ({ f: window.__f, lt: window.__lt }));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await ctx.close();
  const stat = (to) => { const g = f.filter(([t]) => t >= 0 && t <= to).map(([, d]) => d).sort((x, y) => x - y); const l = lt.filter(([t]) => t <= to); return `frames ${g.length} p50 ${pct(g, .5).toFixed(1)} p95 ${pct(g, .95).toFixed(1)} max ${g[g.length - 1].toFixed(1)} | >50ms: ${g.filter((x) => x > 50).length} | longtasks ${l.length} (${l.map(([, d]) => d.toFixed(0)).join(',')})`; };
  const d = (k) => Math.round((z[k] - a[k]) * 1000);
  if (process.env.SLOW) console.log('slow frames (t ms, dt ms):', f.filter(([t, d]) => t >= 0 && t <= 3000 && d > 20).map(([t, d]) => `${t.toFixed(0)}:${d.toFixed(0)}`).join(' '));
  console.log(`run ${run} n=${lvl.n} rate=${RATE}x  2s: ${stat(2000)}`);
  console.log(`      3s: ${stat(3000)} | script ${d('ScriptDuration')} style ${d('RecalcStyleDuration')} layout ${d('LayoutDuration')} task ${d('TaskDuration')} ms`);
}
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args });
try { for (let r = 1; r <= RUNS; r++) await once(browser, r); } finally { await browser.close(); }
