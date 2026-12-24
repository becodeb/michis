// The cat house, hidden behind the cat flap of home: the way in, every secret, the way out, and that it costs nothing to who never finds it.
// Run against a server: PW_DIR=<playwright dir> BASE=http://localhost:3000 node scripts/check-casa.mjs
// SHOTS=<dir> also saves pictures of the secrets while they happen.
import { chromium, quietInstall, settled, BASE } from './lib.mjs';

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${extra}`); };
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const errors = [];

async function open({ next = 600, hash = '#/home', query = '', size = [390, 844], sw = 'block', reducedMotion = 'no-preference', extra = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, serviceWorkers: sw, colorScheme: process.env.THEME || 'light', reducedMotion });
  const page = await context.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.push(`${m.text()} ${m.location().url}`); });
  await quietInstall(page);
  await page.addInitScript(() => { // what the page leaves running
    window.live = { urls: new Set(), docs: 0 };
    const make = URL.createObjectURL.bind(URL); const drop = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (b) => { const u = make(b); live.urls.add(u); return u; };
    URL.revokeObjectURL = (u) => { live.urls.delete(u); drop(u); };
    for (const t of [document, window]) {
      const add = t.addEventListener.bind(t); const rm = t.removeEventListener.bind(t);
      t.addEventListener = (...a) => { live.docs += 1; add(...a); };
      t.removeEventListener = (...a) => { live.docs -= 1; rm(...a); };
    }
  });
  await page.goto(`${BASE}/health`);
  await page.evaluate(([next, extra]) => localStorage.setItem('michis.v1', JSON.stringify({ progress: { next, best: {}, migrated: true }, skin: 'naranja', medals: [50, 100, 200, 300, 500].filter((m) => m < next), settings: { sound: false }, ...extra })), [next, extra]);
  requests.length = 0;
  await page.goto(`${BASE}/${query}${hash}`);
  await page.waitForSelector(hash === '#/casa' ? '.casa' : '.home');
  return { context, page, requests, shot: (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` }) };
}
const homely = (page) => page.waitForFunction(() => { const c = document.querySelectorAll('.casa-room.ready .cat'); return c.length && [...c].every((x) => x.classList.contains('here')); }, null, { timeout: 30000 });
/** Touches a point of the stage (360 x 780 units), `hold` ms long. */
const point = (page, x, y) => page.evaluate(([x, y]) => { const r = document.querySelector('.casa-stage').getBoundingClientRect(); const k = r.width / 360; return [r.left + x * k, r.top + y * k]; }, [x, y]);
const touch = async (page, x, y, hold = 0) => {
  const p = await point(page, x, y);
  if (!hold) { await page.touchscreen.tap(...p); return; }
  await page.mouse.move(...p); await page.mouse.down(); await page.waitForTimeout(hold); await page.mouse.up();
};
const found = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).casa || []);
const until = async (fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await fn()) return true; return false; };
/** Where a cat like this is, in stage units. */
const cat = (page, want) => page.evaluate((want) => { const c = document.querySelector('.casa').house.cats.find((c) => (want === 'asleep' ? c.asleep : c.pose === want)); return c && [c.x, c.y - 30 * c.k]; }, want);

// ---- nobody who does not look for it pays for it
{
  const { context, page, requests } = await open();
  await page.waitForTimeout(1500);
  check('home does not load the house', !requests.some((r) => /casa/.test(r)), requests.filter((r) => /casa/.test(r)).join(' '));
  const flap = await page.evaluate(() => {
    const el = document.querySelector('.cat-flap'); const r = window.flapAt = el.getBoundingClientRect();
    const rest = [...document.querySelectorAll('.home button:not(.cat-flap), .home a')].map((e) => [e.className, e.getBoundingClientRect()]).filter(([, q]) => q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top).map(([c]) => c);
    return { w: r.width, h: r.height, rest, text: el.textContent, label: el.getAttribute('aria-label') };
  });
  check('the flap can be touched and covers nothing', flap.w >= 44 && flap.h >= 44 && !flap.rest.length && !flap.text, JSON.stringify(flap));
  await page.touchscreen.tap(...await page.evaluate(() => { const r = document.querySelector('.cat-flap').getBoundingClientRect(); return [r.left + 24, r.top + 30]; }));
  check('the first touch only swings it', await page.evaluate(() => !!document.querySelector('.cat-flap.swing') && location.hash === '#/home'));
  await page.waitForTimeout(1200);
  await page.locator('.cat-flap').tap();
  await page.waitForTimeout(500);
  const eyes = await page.evaluate(() => { const r = document.querySelector('.cat-flap').getBoundingClientRect(); return { home: location.hash === '#/home', open: getComputedStyle(document.querySelector('.cat-flap .hole i')).opacity === '1', moved: Math.hypot(r.left - flapAt.left, r.top - flapAt.top) }; });
  check('the second shows a pair of eyes, right there', eyes.home && eyes.open && eyes.moved < 1, JSON.stringify(eyes));
  await page.locator('.cat-flap').tap();
  await homely(page);
  await settled(page);
  check('the third opens the house', await page.evaluate(() => location.hash === '#/casa'));
  check('only the way out is a button', await page.evaluate(() => document.querySelectorAll('.casa button').length === 1));
  await page.locator('.casa-back').tap();
  await page.waitForSelector('.home'); await settled(page);
  check('the button goes home', await page.evaluate(() => location.hash === '#/home'));
  await page.evaluate(() => { location.hash = '#/casa'; });
  await homely(page);
  await page.goBack();
  await page.waitForSelector('.home'); await settled(page);
  check('and so does the phone', await page.evaluate(() => location.hash === '#/home'));
  await context.close();
}
for (const size of [[360, 640], [390, 844]]) {
  const { context, page } = await open({ size });
  const s = await page.evaluate(() => { const e = document.scrollingElement; const f = document.querySelector('.cat-flap').getBoundingClientRect(); const n = document.querySelector('.scene').getBoundingClientRect(); return { over: e.scrollHeight - innerHeight, home: document.querySelector('.home').scrollHeight - document.querySelector('.home').clientHeight, inside: f.left >= 0 && f.top >= n.top && f.bottom <= n.bottom }; });
  check(`home still fits at ${size.join('x')}`, s.over <= 0 && s.home <= 0 && s.inside, JSON.stringify(s));
  await context.close();
}

// ---- the secrets
/** Each secret on a fresh visit: how to get it, and what proves that something happened. */
const DAY = '?hoy=2026-06-10&hora=15';
const NIGHT = '?hoy=2026-06-10&hora=22';
const has = (sel) => (page) => page.evaluate((s) => !!document.querySelector(s), sel);
const shown = (thing) => (page) => page.evaluate((t) => { const h = document.querySelector('.casa').house.things[t]; return getComputedStyle((Array.isArray(h) ? h[0] : h).box).opacity > 0.9; }, thing);
/** `n` touches 250 ms apart, like a finger: it does not wait for a busy page to answer the one before. */
const times = (n, x, y) => async (page) => {
  const p = await point(page, x, y);
  const taps = [];
  for (let i = 0; i < n; i++) { taps.push(page.touchscreen.tap(...p)); await new Promise((r) => setTimeout(r, 250)); }
  await Promise.all(taps);
};
const cases = [
  ['luz', DAY, times(1, 30, 310), (page) => page.evaluate(() => document.querySelectorAll('.casa .eyes').length >= 4), 1200],
  ['pez', DAY, times(1, 230, 306), (page) => page.evaluate(() => document.querySelector('.casa').house.things.fish.y < 250), 0],
  ['taza', DAY, times(1, 280, 400), shown('spill'), 200, 45000],
  ['libros', DAY, async (page) => { for (const b of ['bookWhite', 'bookYellow', 'bookRed', 'bookBlue']) { const x = await page.evaluate((b) => document.querySelector('.casa').house.things[b].x, b); await touch(page, x, 225); await page.waitForTimeout(200); } }, has('.casa-stage.partying'), 3500],
  ['cielo', DAY, times(3, 244, 135), shown('cloud'), 4500],
  ['cielo', NIGHT, times(3, 244, 135), shown('star'), 500, 6000, 'cielo-noche'],
  ['caja', DAY, times(3, 64, 735), shown('boxOver'), 2500],
  ['raton', DAY, times(2, 52, 405), shown('mouse'), 2200],
  ['mimos', DAY, async (page) => { const p = await cat(page, 'curl'); await touch(page, p[0], p[1], 2200); }, null, 0],
  ['planta', DAY, times(3, 320, 215), (page) => page.evaluate(() => document.querySelector('.casa').house.things.flower.img.style.transform === 'none'), 1000],
  ['suenio', '?hoy=2026-06-10&hora=3', async (page) => { const p = await cat(page, 'asleep'); await touch(page, ...p); }, has('.casa .cat .float'), 900],
  ['navidad', '?hoy=2026-12-24&hora=15', times(1, 226, 440), has('.casa .twinkle.fast'), 3000],
  ['brujas', '?hoy=2026-10-31&hora=19', times(1, 230, 495), shown('pumpkinLit'), 1200],
  ['gato', '?hoy=2026-08-08&hora=15', times(1, 230, 495), (page) => page.evaluate(() => getComputedStyle(document.querySelector('.casa').house.things.flame.box).opacity < 0.1), 300],
];
for (const [id, query, act, proof, wait, patience = 15000, as = id] of cases) {
  const { context, page, shot } = await open({ hash: '#/casa', query });
  await homely(page);
  await page.waitForTimeout(400);
  await act(page);
  const seen = proof ? await until(() => proof(page), patience) : true;
  const kept = await until(async () => (await found(page)).join() === id, 3000);
  check(`secret: ${as}`, seen && kept, JSON.stringify({ seen, found: await found(page) }));
  if (SHOTS) { await page.waitForTimeout(wait); await shot(`secreto-${as}`); }
  if (id === 'luz') {
    await touch(page, 30, 310);
    check('and the light comes back', await until(() => page.evaluate(() => !document.querySelector('.casa .eyes, .casa-stage.hush')), 4000));
  }
  await context.close();
}

// ---- the frame: it fills in silence, it can be looked at, and it is there on the next visit
{
  const { context, page, shot } = await open({ hash: '#/casa', query: DAY, extra: { casa: ['luz', 'pez', 'taza', 'libros', 'caja', 'planta', 'mimos', 'nope'] } });
  await homely(page);
  await touch(page, 120, 300);
  await page.waitForTimeout(700);
  const w = await page.evaluate(() => document.querySelector('.casa .frame').getBoundingClientRect().width);
  check('the frame comes near', w > 250, w);
  await shot('cuadro');
  await touch(page, 180, 700);
  await page.waitForTimeout(700);
  check('and goes back to the wall', await page.evaluate(() => document.querySelector('.casa .frame').getBoundingClientRect().width < 120));
  check('no numbers and no words about secrets', await page.evaluate(() => !document.querySelector('.casa-room').textContent.replace(/z/g, '').match(/\d|secreto/i)));
  await context.close();
}
{
  const { context, page } = await open({ hash: '#/casa', extra: { casa: 'broken' } });
  await homely(page);
  await touch(page, 30, 310);
  check('a broken save does not close the house', await until(async () => JSON.stringify(await found(page)) === '["luz"]', 3000));
  await context.close();
}

// ---- who is home
for (const [next, n] of [[2, 1], [900, 7]]) {
  const { context, page } = await open({ next, hash: '#/casa', query: DAY });
  await homely(page);
  const who = await page.evaluate(() => document.querySelector('.casa').house.cats.map((c) => c.id));
  check(`${n} at home with ${next - 1} levels solved`, who.length === n && who[0] === 'naranja', who.join());
  await context.close();
}
{
  const { context, page } = await open({ hash: '#/casa', query: '?hoy=2026-06-10&hora=3' });
  await homely(page);
  await page.waitForTimeout(6000);
  const asleep = await page.evaluate(() => document.querySelector('.casa').house.cats.filter((c) => c.asleep).length);
  check('at three in the morning almost everybody sleeps', asleep >= 4, asleep);
  await context.close();
}

// ---- hidden or left, nothing goes on
{
  const { context, page } = await open({ query: DAY });
  await page.waitForTimeout(1500);
  const state = () => page.evaluate(() => ({ urls: live.urls.size, listeners: live.docs, anims: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest?.('.casa')).length, nodes: document.querySelectorAll('.casa').length }));
  const visit = async (ms) => {
    await page.evaluate(() => { location.hash = '#/casa'; });
    await homely(page);
    await page.waitForTimeout(ms);
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.waitForSelector('.home'); await settled(page); await page.waitForTimeout(400);
  };
  await visit(1000);
  const first = await state();
  for (const ms of [0, 300, 2500, 6000, 100]) await visit(ms);
  const last = await state();
  check('five visits leave nothing behind', last.urls <= first.urls && last.listeners <= first.listeners && !last.anims && !last.nodes, JSON.stringify({ first, last }));

  await page.evaluate(() => { location.hash = '#/casa'; });
  await homely(page);
  await page.waitForTimeout(3000);
  const hide = (on) => page.evaluate((on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  const running = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest?.('.casa-stage')).length);
  const before = await running();
  await hide(true); await page.waitForTimeout(300);
  const away = await running();
  await hide(false); await page.waitForTimeout(300);
  check('hidden, everything holds still; back, it goes on', before > 0 && away === 0 && await running() > 0, `${before} ${away}`);
  await context.close();
}

// ---- reduced motion: a quiet house that still answers
{
  const { context, page } = await open({ hash: '#/casa', query: DAY, reducedMotion: 'reduce' });
  await homely(page);
  await page.waitForTimeout(3000);
  const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest?.('.casa-stage') && !a.effect.target.classList.contains('clock') && !(a instanceof CSSTransition)).length);
  await times(3, 320, 215)(page);
  check('with reduced motion nothing moves, and the secrets are there', loops === 0 && await until(async () => (await found(page)).includes('planta'), 3000), loops);
  await context.close();
}

// ---- offline, the first time ever
{
  const { context, page } = await open({ sw: 'allow' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await until(() => page.evaluate(async () => { for (const k of await caches.keys()) if ((await (await caches.open(k)).keys()).some((r) => r.url.endsWith('/casa.css'))) return true; return false; }), 20000);
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.evaluate(() => { location.hash = '#/casa'; });
  const ok = await homely(page).then(() => true, () => false);
  check('it opens without a network', ok && await page.evaluate(() => getComputedStyle(document.querySelector('.casa-room')).overflow === 'hidden'));
  await context.close();
}

check('no errors', !errors.length, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
