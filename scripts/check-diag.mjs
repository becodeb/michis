// /diag end to end, headless with the CPU throttled: runs the benchmark (one round), checks every variant produced numbers, the table
// is shown, the board state is untouched (progress unchanged) and the server stored the report as kind "diag".
// Usage: PERF_KEY=test BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/check-diag.mjs   (the server needs PERF_KEY=test too)
import { chromium, BASE } from './lib.mjs';
const KEY = process.env.PERF_KEY || 'test';
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 775 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const cdp = await ctx.newCDPSession(page);
await page.goto(`${BASE}/diag`);
await page.waitForSelector('#go1');
const before = await page.evaluate(() => localStorage.getItem('michis.v1'));
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.click('#go1');
await page.waitForFunction(() => window.__diag, null, { timeout: 420000 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const d = await page.evaluate(() => window.__diag);
const runs = d.body.diag.runs;
check('seven variants ran once each', runs.length === 7 && new Set(runs.map((r) => r.id)).size === 7, runs.map((r) => r.id).join(','));
for (const r of runs) {
  const ok = !r.aborted && r.x.n === 20 && r.xd.n === 8 && r.cat.n >= 8 && r.win && r.win.n > 20 && Number.isFinite(r.sheet) && r.frames.n > 50 && Number.isFinite(r.cat.p95);
  check(`variant ${r.id} produced numbers`, ok, `cat p50 ${r.cat.p50} p95 ${r.cat.p95} | X p95 ${r.x.p95} | win p95 ${r.win?.p95} max ${r.win?.max} | sheet ${r.sheet} ms | loaf ${r.loaf.n}`);
}
check('the table shows every variant', (await page.locator('#dg-table tbody tr').count()) === 7);
check('device block has the GPU and the screen', !!d.body.diag.gpu && d.body.device.dpr === 3 && Array.isArray(d.body.device.viewport), JSON.stringify(d.body.diag.gpu));
check('idle frame stats recorded', d.body.diag.idleFrame.n > 10, `p50 ${d.body.diag.idleFrame.p50}`);
check('light mode was forced only for its own variant', runs.filter((r) => r.cfg.light).length === 1 && !(await page.evaluate(() => document.documentElement.dataset.lite)));
check('the player progress was not touched', (await page.evaluate(() => localStorage.getItem('michis.v1'))) === before);
check('the report was sent and accepted', d.sent === 'ok', d.sent);
const res = await fetch(`${BASE}/api/perf/diag?n=5`, { headers: { 'x-perf-key': KEY } });
const stored = res.ok ? (await res.json()).runs : [];
const mine = stored.find((r) => r.iid === d.body.iid && r.t === d.body.t);
check('the server stored it as kind "diag"', !!mine && mine.kind === 'diag' && mine.diag.runs.length === 7, `${res.status} ${stored.length} stored`);
check('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
console.log(bad ? `${bad} failed` : 'all checks passed');
process.exit(bad ? 1 : 0);
