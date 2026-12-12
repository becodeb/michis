// Field telemetry end to end: forces it on, plays a level to the win with the CPU throttled 4x, and checks that the server
// received a report with device info, cat tap->visible numbers, win frame stats and long frames, that the read endpoints refuse
// requests without the key, and that "Copiar diagnóstico" copies valid JSON.
// Usage: PERF_KEY=test PORT=3122 DATA_DIR=... node server.js &  then  BASE=http://localhost:3122 PERF_KEY=test NODE_PATH=/tmp/pw/node_modules node scripts/check-telemetry.mjs
import { chromium, BASE, settled } from './lib.mjs';
const KEY = process.env.PERF_KEY || 'test';
const LEVEL = +(process.env.LEVEL || 400);
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };
const get = (p, key) => fetch(`${BASE}${p}`, { headers: key ? { 'x-perf-key': key } : {} });

const before = (await (await get('/api/perf?n=500', KEY)).json()).reports.length;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript((n) => {
  localStorage.setItem('michis.perf.force', '1');
  if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: n, best: {} }, install: { last: Date.now(), done: true } }));
  window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
}, LEVEL);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
let posts = 0;
page.on('request', (r) => { if (r.url().endsWith('/api/perf') && r.method() === 'POST') posts++; });
const cdp = await ctx.newCDPSession(page);
await page.goto(`${BASE}/#/home`); await page.waitForSelector('button'); await page.waitForTimeout(800);
const lvl = await page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); const l = await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, LEVEL);
await page.evaluate((n) => { location.hash = `#/play/${n}`; }, LEVEL);
await page.waitForSelector('.board .cell'); await settled(page); await page.waitForTimeout(500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const at = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
const dt = async (i) => { const { x, y } = await at(i); await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); };
// a plain X, a drag, then every cat; the last one wins
const wrong = (lvl.solution[0] + 1) % lvl.n;
const { x, y } = await at(wrong); await page.touchscreen.tap(x, y); await page.waitForTimeout(500);
{ // a drag along the last row, away from its cat
  const row = lvl.n - 1; let a = 0; while (lvl.solution[row] >= a && lvl.solution[row] <= a + 2) a++;
  const p0 = await at(row * lvl.n + a), p1 = await at(row * lvl.n + a + 2);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move((p0.x + p1.x) / 2, p0.y, { steps: 4 }); await page.mouse.move(p1.x, p0.y, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(500);
}
for (let r = 0; r < lvl.n; r++) { await dt(r * lvl.n + lvl.solution[r]); await page.waitForTimeout(250); }
await page.waitForSelector('.sheet', { timeout: 15000 });
await page.waitForTimeout(3600); // the 3 s of win frames, then the report goes out
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

const after = (await (await get('/api/perf?n=500', KEY)).json()).reports;
check('a report reached the server', after.length > before, `${after.length - before} new`);
const win = after.find((r) => r.reason === 'win' && r.level?.num === LEVEL) || after[0];
check('device info', win.device?.ua && win.device.dpr === 2 && Array.isArray(win.device.viewport) && win.device.viewport[0] === 390 && typeof win.device.cores === 'number' && win.device.build && win.device.lite && 'reduced' in win.device && 'standalone' in win.device, JSON.stringify({ ua: win.device?.ua?.slice(0, 30), dpr: win.device?.dpr, vp: win.device?.viewport, cores: win.device?.cores, mem: win.device?.mem, build: win.device?.build }));
check('cat tap -> visible numbers', win.m.cat.n >= lvl.n - 1 && win.m.cat.p50 > 0 && win.m.cat.p95 >= win.m.cat.p50, JSON.stringify(win.m.cat));
check('X tap -> visible numbers', win.m.x.n >= 1 && win.m.x.p50 > 0, JSON.stringify(win.m.x));
check('level open time', win.m.open > 0, String(win.m.open));
check('win frame stats (p50, p95, max, > 50 ms)', win.m.win && win.m.win.n > 20 && win.m.win.p95 >= win.m.win.p50 && win.m.win.max >= win.m.win.p95 && typeof win.m.win.over50 === 'number', JSON.stringify(win.m.win));
check('win sheet time', win.m.sheet > 0, String(win.m.sheet));
check('long animation frames with attribution', win.loaf.api && win.loaf.n > 0 && win.loaf.top.length > 0 && win.loaf.top.every((l) => l.d >= 50) && win.loaf.top.some((l) => l.sc.length && (l.sc[0].s || l.sc[0].i)), `${win.loaf.n} frames, worst ${win.loaf.top[0]?.d} ms ${JSON.stringify(win.loaf.top[0]?.sc?.[0])}`);
check('event timing recorded', win.m.ev.n > 0 && win.m.ev.delay.n > 0, JSON.stringify(win.m.ev.delay));
check('X drag -> visible numbers', win.m.xd.n >= 1 && win.m.xd.p50 > 0, JSON.stringify(win.m.xd));
check('the report says which ambient was playing', win.device.ambient === 'epic', String(win.device.ambient));
check('the report says how often the effects tier changed and why (none here)', win.device.lite.tier === 0 && win.device.lite.n === 0 && Array.isArray(win.device.lite.log) && win.device.lite.on === false, JSON.stringify(win.device.lite));
const text = JSON.stringify(win);
check('report under 16 KB', text.length <= 16200, `${text.length} chars as stored`);
check('anonymous: no token, name or friend data', !/token|"name"|invite|friends/i.test(text));
check('one report for the level', posts === 1, `${posts} sent`);

const nokey = await get('/api/perf'); const wrongKey = await get('/api/perf', 'nope'); const sumNoKey = await get('/api/perf/summary');
check('GET without the key is refused', nokey.status === 401 && wrongKey.status === 401 && sumNoKey.status === 401, `${nokey.status}/${wrongKey.status}/${sumNoKey.status}`);
check('summary with the key', (await get('/api/perf/summary', KEY)).status === 200);

// the settings sheet: copy the diagnostic
await page.evaluate(() => { document.querySelectorAll('.sheet-back').forEach((n) => n.remove()); });
await page.evaluate(async () => { const m = await import(V('/js/screens/settings.js')); m.openSettings(); });
await page.waitForSelector('.sheet');
const copyBtn = page.locator('.sheet .btn', { hasText: 'Copiar diagnóstico' });
check('"Copiar diagnóstico" is at the bottom of the settings sheet', (await page.evaluate(() => [...document.querySelectorAll('.sheet .field')].pop()?.textContent || '')).includes('Diagnóstico'));
check('the settings sheet has the Ambiente switch with Épico on', (await page.locator('.sheet .seg[aria-label=Ambiente] button.on').textContent()) === 'Épico');
// the ambient travels with the device info and with the copied diagnostic
await page.evaluate(async () => { (await import(V('/js/storage.js'))).setSetting('ambient', 'relax'); });
check('device info says relax after the switch', (await page.evaluate(async () => (await import(V('/js/telemetry.js'))).deviceInfo().ambient)) === 'relax');
await copyBtn.tap();
await page.waitForFunction(() => document.querySelector('.sheet .btn span[class], .sheet')?.textContent.includes('Copiado'), null, { timeout: 3000 }).catch(() => {});
const label = await page.evaluate(() => [...document.querySelectorAll('.sheet .btn')].pop().textContent);
check('button says Copiado', label === 'Copiado', label);
const clip = await page.evaluate(() => navigator.clipboard.readText());
let parsed = null; try { parsed = JSON.parse(clip); } catch { /* reported below */ }
check('clipboard holds valid JSON with the last report', parsed && parsed.v === 1 && parsed.device?.ua && parsed.m?.cat?.n > 0, `${clip.length} chars`);
check('the copied diagnostic carries the ambient', parsed && ['epic', 'relax'].includes(parsed.device?.ambient), String(parsed?.device?.ambient));
await page.waitForTimeout(2300);
check('label goes back after 2 s', (await page.evaluate(() => [...document.querySelectorAll('.sheet .btn')].pop().textContent)) === 'Copiar diagnóstico');
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(bad ? 1 : 0);
