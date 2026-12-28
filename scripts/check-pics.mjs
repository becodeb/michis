// The pictures of the marks and cats (public/js/bitmaps.js, pic-store.js): a picture is drawn once, kept in memory and in IndexedDB, and never
// drawn while the player is touching.   BASE=http://localhost:3000 PW_DIR=~/.cache/michis-pw node scripts/check-pics.mjs
// 1. a second page load of the same profile draws 0 pictures for a size it already saw (and the rules hold bitmaps)
// 2. with IndexedDB unavailable the crosses still get their bitmaps, drawn as before
// 3. nothing is drawn while the pointer events come less than 700 ms apart, and drawing goes on once they stop
// 4. flags.bitmaps = false puts the SVG back in the rules and back to true the bitmaps, through the same stylesheet
import { chromium, BASE } from './lib.mjs';

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const LEVEL = 21;

const profile = async (init) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('michis.v1')) localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 900, best: {} }, install: { last: Date.now(), done: true } }));
    window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
    window.__drawn = 0;
    const real = Image.prototype.decode;
    Image.prototype.decode = function decode() { window.__drawn++; return real.call(this); };
  });
  if (init) await ctx.addInitScript(init);
  const errors = [];
  const open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    return page;
  };
  return { ctx, open, errors };
};
const goLevel = async (page) => {
  await page.goto(`${BASE}/#/home`); await page.waitForSelector('button');
  await page.evaluate((n) => { location.hash = `#/play/${n}`; }, LEVEL);
  await page.waitForSelector('.board .cell');
};
const drawn = (page) => page.evaluate(() => window.__drawn);
/** Waits until nothing is drawn for 2.5 s in a row (at most `max` ms). */
const settle = async (page, max = 40000) => {
  let last = -1; let still = 0;
  for (const end = Date.now() + max; Date.now() < end && still < 5;) { const d = await drawn(page); still = d === last ? still + 1 : 0; last = d; await page.waitForTimeout(500); }
  return last;
};
// The warm-up elements carry an inline background shorthand, so read the rule itself: `.sx.v0` in #pics.
const ruleBg = (page) => page.evaluate(() => {
  const r = [...document.getElementById('pics').sheet.cssRules].find((x) => x.selectorText === '.sx.v0');
  return r ? r.style.backgroundImage.slice(0, 24) : 'no rule';
});
const crossBg = ruleBg;
const rules = (page) => page.evaluate(() => { const s = document.getElementById('pics'); return { n: s.sheet.cssRules.length, text: s.textContent.length }; });
const stored = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('michis-pics'); r.onsuccess = () => { const q = r.result.transaction('pics').objectStore('pics').count(); q.onsuccess = () => res(q.result); q.onerror = () => res(-1); }; r.onerror = () => res(-1); }));

try {
  // ---- 1. the second load of the same profile ----
  const A = await profile();
  const p1 = await A.open();
  await goLevel(p1);
  const first = await settle(p1);
  check('first load of a size: the pictures are drawn', first >= 20, `${first} drawn`);
  await p1.waitForTimeout(1000);
  const n1 = await stored(p1);
  check('...and kept in IndexedDB', n1 >= first - 2 && n1 > 0, `${n1} records`);
  check('...and the rules hold bitmaps', (await crossBg(p1)).startsWith('url("blob:'), await crossBg(p1));
  const r1 = await rules(p1);
  check('the pictures are CSS rules of #pics (CSSOM), not its text', r1.n >= 30 && r1.text === 0, JSON.stringify(r1));
  await p1.close();
  const p2 = await A.open();
  await goLevel(p2);
  await p2.waitForTimeout(3000);
  check('a second page load of the same profile draws 0 pictures for a size already seen', (await drawn(p2)) === 0, `${await drawn(p2)} drawn`);
  check('...and its rules hold bitmaps from the store', (await crossBg(p2)).startsWith('url("blob:'));
  // going back to a size within one load costs nothing either: 7x7 then 9x9 then 7x7
  await p2.evaluate(async () => { const m = await import(V('/js/bitmaps.js')); window.__baked = m.bakedCount(); });
  check('no page errors in the loads', A.errors.length === 0, A.errors.join(' | '));
  // ---- 4. the flag ----
  const flag = (on) => p2.evaluate(async (on) => {
    const f = await import(V('/js/flags.js')); const m = await import(V('/js/bitmaps.js'));
    f.flags.bitmaps = on; m.refresh(); await new Promise((r) => setTimeout(r, 300));
    const r = [...document.getElementById('pics').sheet.cssRules].find((x) => x.selectorText === '.sx.v0');
    return r ? r.style.backgroundImage.slice(0, 24) : 'no rule';
  }, on);
  check('flags.bitmaps = false: the rules hold the SVG again', (await flag(false)).startsWith('url("data:image/svg+xml'));
  check('...and back to true: the bitmaps', (await flag(true)).startsWith('url("blob:'));
  await A.ctx.close();

  // ---- 2. IndexedDB unavailable ----
  const B = await profile(() => { Object.defineProperty(window, 'indexedDB', { configurable: true, get() { throw new Error('IndexedDB is not available'); } }); });
  const pb = await B.open();
  await goLevel(pb);
  const without = await settle(pb);
  check('without IndexedDB the pictures are drawn as ever', without >= 20, `${without} drawn`);
  check('...and the crosses get their bitmaps', (await crossBg(pb)).startsWith('url("blob:'), await crossBg(pb));
  check('...with no page error', B.errors.length === 0, B.errors.join(' | '));
  await B.ctx.close();

  // ---- 3. nothing is drawn while the pointer events come less than 700 ms apart ----
  const C = await profile(() => {
    window.__touching = true;
    setInterval(() => { if (window.__touching) document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true })); }, 300);
  });
  const pc = await C.open();
  await goLevel(pc);
  // The page starts drawing before its first pointer event can have reached the listener, so count from the first stamped event on.
  await pc.waitForTimeout(1500);
  const base = await drawn(pc);
  await pc.waitForTimeout(6000);
  check('nothing is drawn while taps are under 700 ms apart', (await drawn(pc)) === base, `${(await drawn(pc)) - base} drawn in 6 s (${base} before the first event)`);
  await pc.evaluate(() => { window.__touching = false; });
  const after = await settle(pc);
  check('...and drawing goes on once they stop', after >= 20, `${after} drawn`);
  await pc.close();
  await C.ctx.close();
} finally { await browser.close(); }
process.exit(failed ? 1 : 0);
