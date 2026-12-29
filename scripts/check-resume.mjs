// Coming back to the app never loses a game nor starts a finished one over.   BASE=http://localhost:3000 PW_DIR=~/.cache/michis-pw node scripts/check-resume.mjs
// 1. a level left half way is there after a reload, with its marks and its clock
// 2. the app closed on the win sheet opens at home, not on the same level from zero (normal, calm and daily)
// 3. a finished level played again (a friend's challenge) and left half way is there too
// 4. two windows of the game: what one saves is never erased by the other, and the other's home follows
import { chromium, BASE } from './lib.mjs';

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const N = 66;
const profile = async (extra = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify(s));
    window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
  }, { progress: { next: N, best: {}, migrated: true }, install: { last: Date.now(), done: true }, ...extra });
  return ctx;
};
const open = async (ctx, hash) => { const page = await ctx.newPage(); await page.goto(`${BASE}/${hash}`); await page.waitForSelector('.screen'); await page.waitForTimeout(700); return page; };
const reload = async (page) => { await page.reload(); await page.waitForSelector('.screen'); await page.waitForTimeout(900); };
const spots = (page) => page.evaluate(() => [...document.querySelectorAll('.board .cell')].map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
const at = (page) => page.evaluate(() => ({ hash: location.hash, home: !!document.querySelector('.screen.home'), marks: document.querySelectorAll('.cell .st').length + document.querySelectorAll('.cell .cat').length, timer: document.querySelector('.timer')?.textContent }));
const cross = async (page, cells) => { const s = await spots(page); for (const i of cells) { await page.touchscreen.tap(...s[i]); await page.waitForTimeout(450); } };
const level = (page, kind) => page.evaluate(async ([kind, n]) => { const m = await import(V('/js/levels.js')); const l = kind === 'daily' ? m.dailyLevel() : kind === 'calm' ? await m.calmLevel(3) : await m.levelByNumber(n); return { n: l.n, solution: l.solution }; }, [kind, N]);
const win = async (page, kind) => {
  const l = await level(page, kind); const s = await spots(page);
  for (let r = 0; r < l.n; r++) { const p = s[r * l.n + l.solution[r]]; await page.touchscreen.tap(...p); if (kind !== 'calm') await page.touchscreen.tap(...p); await page.waitForTimeout(400); }
  await page.waitForSelector('.win', { timeout: 8000 });
};

try {
  // ---- 1 ----
  const A = await profile();
  const a = await open(A, `#/play/${N}`);
  await cross(a, [1, 5, 12, 20]);
  await a.waitForTimeout(1500);
  const before = await at(a);
  await reload(a);
  const after = await at(a);
  check('a level left half way comes back with its marks and its clock', before.marks === 4 && after.marks === 4 && after.timer !== '0:00', JSON.stringify([before, after]));
  // ---- 2 ----
  for (const [kind, hash, extra] of [['normal', `#/play/${N}`, {}], ['calm', '#/calm/3', { settings: { calm: true }, calm: { next: 3 } }], ['daily', '#/daily', {}]]) {
    const B = await profile(extra);
    const b = await open(B, hash);
    await win(b, kind);
    await reload(b);
    const r = await at(b);
    check(`${kind}: closed on the win sheet, the app opens at home and not on the same level from zero`, r.home && r.hash === '#/home', JSON.stringify(r));
    await B.close();
  }
  // ---- 3 ----
  const C = await profile();
  const c = await open(C, '#/home');
  await c.goto(`${BASE}/?reto=20&t=60000&de=Ana`); await c.waitForTimeout(1200);
  await c.getByRole('button', { name: 'Jugar', exact: true }).last().click(); await c.waitForSelector('.board .cell'); await c.waitForTimeout(700);
  await cross(c, [1, 5, 12]);
  await c.waitForTimeout(600);
  await reload(c);
  const again = await at(c);
  check('a finished level played again and left half way comes back too', again.hash === '#/play/20' && again.marks === 3, JSON.stringify(again));
  // ---- 4 ----
  const D = await profile();
  const other = await open(D, '#/home');
  const d = await open(D, `#/play/${N}`);
  await cross(d, [1, 5, 12, 20]);
  await d.waitForTimeout(600);
  await other.evaluate(async () => { (await import(V('/js/storage.js'))).save(); });
  const saved = await d.evaluate((n) => { const g = JSON.parse(localStorage.getItem('michis.v1')).boards[`n:${n}`]; return g ? [...g.marks].filter((x) => x !== '0').length : 0; }, N);
  check('another window that saves does not erase the level of this one', saved === 4, `${saved} marks saved`);
  await d.evaluate(async (n) => { (await import(V('/js/storage.js'))).recordLevel(n, 60000, 0, 0); }, N);
  await other.waitForTimeout(500);
  const next = await other.evaluate(async () => ({ next: (await import(V('/js/storage.js'))).nextLevel(), text: document.querySelector('.screen.home:not(.out)').textContent }));
  check('...and its home goes on to the next level', next.next === N + 1 && next.text.includes(String(N + 1)), String(next.next));
} finally { await browser.close(); }
console.log(failed ? `${failed} failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
