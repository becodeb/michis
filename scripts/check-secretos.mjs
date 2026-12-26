// The small puzzles around the game that end in something to wear, and that they are only looks: each one played as a player would, the ways of
// almost doing it, what is put on, taken off and kept, the quilt on every size of board, and the colour of a name as a friend sees it.
// Run against a server: PW_DIR=<playwright dir> BASE=http://localhost:3000 node scripts/check-secretos.mjs
// SHOTS=<dir> also saves pictures. The server's rate limits have to allow a few dozen calls.
import { readFileSync } from 'node:fs';
import { chromium, quietInstall, settled, tapCell, doubleTap, cellCenter, BASE } from './lib.mjs';

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : typeof extra === 'string' ? extra : JSON.stringify(extra)}`); };
const { SHOTS } = process.env;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const errors = [];
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await fn()) return true; return false; };

async function open({ hash = '#/home', query = '', size = [390, 844], theme = 'light', reducedMotion = 'no-preference', save = {}, next = 600 } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme, reducedMotion });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.push(`${m.text()} ${m.location().url}`); });
  await quietInstall(page);
  await page.goto(`${BASE}/health`);
  await page.evaluate(([next, save]) => localStorage.setItem('michis.v1', JSON.stringify({ progress: { next, best: {}, migrated: true }, skin: 'naranja', settings: { sound: false }, ...save })), [next, save]);
  await page.goto(`${BASE}/${query}${hash}`);
  await page.waitForSelector({ '#/home': '.home .nap', '#/casa': '.casa' }[hash] || '.cell');
  await settled(page);
  if (hash === '#/casa') await page.waitForFunction(() => { const c = document.querySelectorAll('.casa-room.ready .cat'); return c.length && [...c].every((x) => x.classList.contains('here')); }, null, { timeout: 30000 });
  return { context, page, shot: (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` }) };
}
const looks = (page) => page.evaluate(() => ({ found: [], news: [], board: null, wear: null, name: null, party: null, ...JSON.parse(localStorage.getItem('michis.v1')).looks }));
const has = (page, sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const settings = async (page) => { await page.locator('.gear').tap(); await page.waitForSelector('.sheet-back.in'); await page.waitForTimeout(350); };
const home = async (page) => { await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForSelector('.home .nap'); await settled(page); };
/** What home says, if it says something within `ms`. */
const told = async (page, ms = 5000) => ((await until(() => has(page, '.bubble.news:not(:empty)'), ms)) ? page.locator('.bubble.news').textContent() : null);

// ---- before finding anything, nothing tells that there is something
{
  const { context, page } = await open();
  await page.waitForTimeout(1600);
  check('home says nothing', !(await has(page, '.bubble')) && !(await has(page, '.wear')));
  await settings(page);
  check('settings have no details group', !(await has(page, '.looks')) && !/detalles|secret|colcha|moño/i.test(await page.locator('.sheet').textContent()));
  await context.close();
}

// ---- the name of the game
const key = async (page, k) => { // by where each letter is now, near its middle
  const p = await page.evaluate((k) => { const r = document.querySelectorAll('.wordmark text')[k].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.55]; }, k);
  await page.touchscreen.tap(...p); await page.waitForTimeout(330);
};
{
  const { context, page, shot } = await open();
  check('the name still reads as Michis', await page.evaluate(() => { const w = document.querySelector('.wordmark'); return w.tagName === 'H1' && w.getAttribute('aria-label') === 'Michis' && [...w.querySelectorAll('text')].map((t) => t.textContent).join('') === 'Michis'; }));
  await key(page, 0);
  check('a touch brings it closer, inside the screen and clear of the gear', await page.evaluate(() => { const r = document.querySelector('.wordmark svg').getBoundingClientRect(); const g = document.querySelector('.gear').getBoundingClientRect(); return r.width > 190 && r.left > 0 && r.right < g.left; }));
  const wide = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.wordmark text')].map((t) => t.getBoundingClientRect().height)));
  check('the letters are tall enough for a finger', wide >= 44, String(wide));
  for (const k of [1, 2, 3, 4, 5, 5, 3, 2, 0, 0, 2, 3, 4]) await key(page, k);
  check('playing up, down and almost does nothing', !(await looks(page)).found.length);
  await shot('nombre');
  for (const k of [0, 2, 3, 5]) await key(page, k);
  const l = await looks(page);
  check('the tune of the win is found', l.found.join() === 'color' && l.name === 'rosa', l);
  check('and home says it once', /colores para tu nombre/.test(await told(page)));
  await shot('novedad-color');
  check('the name goes back to its place', await until(() => page.evaluate(() => document.querySelector('.wordmark').getBoundingClientRect().width < 110)));
  await page.reload(); await page.waitForSelector('.home .nap');
  check('after a reload it is not said again, and it is kept', (await told(page, 2500)) === null && (await looks(page)).name === 'rosa');
  await settings(page);
  check('settings now have only what was found', await page.evaluate(() => document.querySelectorAll('.looks .look-row').length === 1 && document.querySelectorAll('.looks .dot').length === 6 && !document.querySelector('.looks [role="switch"]')));
  await shot('ajustes-color');
  await page.locator('.looks .dot').nth(3).tap();
  check('another colour', (await looks(page)).name === 'azul');
  await page.locator('.looks .dot').first().tap();
  check('or none', (await looks(page)).name === null);
  await context.close();
}
{
  const { context, page } = await open({ reducedMotion: 'reduce', size: [360, 640] });
  for (const k of [0, 2, 3, 5]) await key(page, k);
  check('with reduced motion, no sound and a small phone the tune works too', (await looks(page)).found.join() === 'color');
  await context.close();
}

// ---- the sleeping cat
const stroke = async (page, { passes = 7, width = 130, ms = 520, dy = 0 } = {}) => {
  const r = await page.evaluate(() => { const b = document.querySelector('.nap .cat').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  const client = await page.context().newCDPSession(page);
  const send = (type, x, y) => client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', r[0] - width / 2, r[1]);
  const steps = Math.max(2, Math.round(ms / 32));
  const start = Date.now();
  let k = 0;
  for (let p = 0; p < passes; p++) for (let s = 1; s <= steps; s++) {
    const f = s / steps;
    await send('touchMove', r[0] - width / 2 + width * (p % 2 ? 1 - f : f), r[1] + dy * ((p + f) / passes));
    k += 1;
    await new Promise((res) => setTimeout(res, Math.max(0, start + (k * ms) / steps - Date.now())));
  }
  await send('touchEnd');
};
{
  const { context, page, shot } = await open();
  await stroke(page, { passes: 14, ms: 70 });
  await page.waitForTimeout(200);
  check('a quick rub is not it', !(await looks(page)).found.length && await page.evaluate(() => location.hash === '#/home'));
  await stroke(page, { passes: 1, width: 140, ms: 600 });
  await stroke(page, { passes: 3 });
  check('nor is a short one', !(await looks(page)).found.length);
  await page.waitForTimeout(1700);
  check('and the cat goes back to sleep', await page.evaluate(() => document.querySelector('.nap .cat').dataset.expr === 'blink' && !document.querySelector('.bubble')));
  await stroke(page);
  const l = await looks(page);
  check('stroked slowly it purrs, and there is a scarf', l.found.join() === 'bufanda' && l.wear === 'bufanda' && await has(page, '.nap .wear'), l);
  check('home tells', /bufanda/.test(await told(page)));
  await shot('novedad-bufanda');
  check('still at home', await page.evaluate(() => location.hash === '#/home'));
  await page.locator('.nap').tap({ position: { x: 100, y: 90 } });
  check('a tap still wakes it', await until(() => page.evaluate(() => location.hash === '#/collection')));
  await context.close();
}
{
  const { context, page } = await open();
  await page.locator('.swap-badge').tap();
  check('and the paw still opens the michis', await until(() => page.evaluate(() => location.hash === '#/collection')));
  await context.close();
}

// ---- the corners of a board
const marks = (page) => page.evaluate(() => [...document.querySelectorAll('.cell')].map((c) => (c.querySelector('.st:not(.leaving)') ? 1 : c.querySelector('.cat:not(.leaving)') ? 2 : 0)));
{
  const { context, page, shot } = await open({ hash: '#/play/12', next: 12 }); // 7x7
  const n = await page.evaluate(() => Math.sqrt(document.querySelectorAll('.cell').length));
  const corners = [0, n - 1, n * n - 1, n * (n - 1)];
  const none = async (name) => { await page.waitForTimeout(600); check(name, !(await looks(page)).found.length, await looks(page)); };
  const clear = async () => { for (let i = 0; i < 40 && (await marks(page)).some(Boolean); i++) { await page.locator('.tool', { hasText: 'Deshacer' }).tap(); await page.waitForTimeout(60); } };
  for (const i of corners.slice(0, 3)) { await tapCell(page, i); await page.waitForTimeout(340); }
  await tapCell(page, 1);
  await none('three corners and another cell are nothing');
  await tapCell(page, corners[3]); await page.waitForTimeout(400);
  await tapCell(page, 1); // takes the odd one off: only corners stay, but the last thing done was not crossing one
  await none('nor are the corners left after taking another one off');
  await clear();
  for (const i of corners.slice(0, 3)) { await tapCell(page, i); await page.waitForTimeout(340); }
  await doubleTap(page, corners[3]);
  await none('nor three corners and a cat');
  await clear();
  for (const i of corners) { await tapCell(page, i); await page.waitForTimeout(340); }
  check('the four corners first', await until(async () => (await looks(page)).found.join() === 'mono'));
  check('and the board says nothing', !(await has(page, '.bubble, .toast, .popover, .sheet-back')) && !(await has(page, '.wear')) && (await marks(page)).filter(Boolean).length === 4);
  await shot('esquinas');
  await home(page);
  check('home does', /moño/.test(await told(page)));
  check('and the cat has it on', await page.evaluate(() => document.querySelector('.nap .wear')?.dataset.wear === 'mono'));
  await shot('novedad-mono');
  await settings(page);
  check('it can be taken off', await page.evaluate(() => document.querySelectorAll('.looks .look-row').length === 1));
  await page.locator('.looks button', { hasText: 'Nada' }).tap();
  check('and it is off at once', (await looks(page)).wear === null && !(await has(page, '.nap .wear')));
  await page.reload(); await page.waitForSelector('.home .nap');
  check('and after a reload', !(await has(page, '.nap .wear')) && (await looks(page)).found.join() === 'mono');
  await context.close();
}
{
  // a hint and the automatic crosses
  const { context, page } = await open({ hash: '#/play/12', next: 12, save: { settings: { sound: false, autoX: true } } });
  const n = await page.evaluate(() => Math.sqrt(document.querySelectorAll('.cell').length));
  await page.locator('.tool', { hasText: 'Pista' }).tap(); await page.waitForTimeout(500);
  await page.locator('.tool', { hasText: 'Pista' }).tap(); await page.waitForTimeout(500);
  for (let i = 0; i < 40 && (await marks(page)).some(Boolean); i++) { await page.locator('.tool', { hasText: 'Deshacer' }).tap(); await page.waitForTimeout(60); }
  await doubleTap(page, 0); await page.waitForTimeout(700);
  check('hints and automatic crosses find nothing', !(await looks(page)).found.length && n === 7, await looks(page));
  await context.close();
}
{
  // a corner that a hint crossed is not one the player did, and a hint used before does not spoil the rest of the level
  const { context, page } = await open({ hash: '#/play/12', next: 12 });
  const run = (aided) => page.evaluate(async (aided) => {
    const base = `/v/${document.querySelector('meta[name="build"]').content}/js/`;
    const { Board } = await import(`${base}board.js`);
    const level = await (await import(`${base}levels.js`)).levelByNumber(12);
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0;z-index:99'; document.body.append(host);
    let times = 0;
    const b = new Board(host, level, { onCorners: () => { times += 1; } });
    b.fit(340, 340); b.board.style.width = 'max-content'; b.board.style.padding = '0';
    const tap = (i) => { const r = b.cells[i].getBoundingClientRect(); for (const t of ['pointerdown', 'pointerup']) b.board.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: r.left + 9, clientY: r.top + 9 })); };
    b.board.setPointerCapture = () => {};
    if (aided) b.applyMoves([{ i: 0, mark: 'x' }]); else { b.hints = 1; tap(0); }
    for (const i of [6, 42, 48]) tap(i);
    await new Promise((r) => setTimeout(r, 500));
    const early = times;
    b.undo(); b.undo();
    await new Promise((r) => setTimeout(r, 500));
    host.remove();
    return [early, times];
  }, aided);
  check('a corner crossed by a hint does not count', (await run(true)).join() === '0,0');
  check('a hint used before does not matter, and undoing does nothing more', (await run(false)).join() === '1,1');
  await context.close();
}

// ---- the house: the building across the street, the page on the wall and the frame
const touch = async (page, x, y) => page.touchscreen.tap(...await page.evaluate(([x, y]) => { const r = document.querySelector('.casa-stage').getBoundingClientRect(); const k = r.width / 360; return [r.left + x * k, r.top + y * k]; }, [x, y]));
const near = (page, sel) => page.evaluate((s) => { const e = document.querySelector(`.casa ${s}.near`); return e ? e.getBoundingClientRect().width : 0; }, sel);
const pane = (page, i) => page.evaluate((i) => { const r = document.querySelectorAll('.casa .pane')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }, i);
{
  const { context, page, shot } = await open({ hash: '#/casa', query: '?hoy=2026-06-10&hora=22', size: [360, 640] });
  await touch(page, 296, 140); await page.waitForTimeout(700);
  check('at night the building across the street comes near', await near(page, '.facade') > 200, String(await near(page, '.facade')));
  check('with windows for a finger, one of them lit', (await pane(page, 0))[2] >= 44 && await page.evaluate(() => document.querySelectorAll('.casa .pane.lit').length === 1));
  const press = async (i) => { const [x, y] = await pane(page, i); await page.touchscreen.tap(x, y); await page.waitForTimeout(250); };
  for (const i of [0, 9, 14]) await press(i); // one per row and column, but not per colour
  await page.waitForTimeout(700);
  check('four lights that break the rules are nothing', !(await looks(page)).found.length && await near(page, '.facade') > 0);
  for (const i of [0, 9, 14]) await press(i);
  for (const i of [1, 8]) await press(i);
  await shot('edificio');
  await press(14);
  check('one per row, column and colour is', await until(async () => (await looks(page)).found.join() === 'colcha'));
  check('and it goes back to the street', await until(async () => !(await near(page, '.facade'))));
  await home(page);
  check('home tells about the quilt', /colcha/.test(await told(page)));
  check('on one line, inside a small phone', await until(() => page.evaluate(() => { const r = document.querySelector('.bubble.news').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height < 44; }), 1000));
  await shot('novedad-colcha');
  await page.evaluate(() => { location.hash = '#/play/12'; }); await page.waitForSelector('.cell');
  check('and the board has it', await has(page, '.board.quilted'));
  await home(page);
  await settings(page);
  await page.locator('.looks .toggle, .looks [role="switch"], .looks label').first().tap();
  check('it comes off in settings', (await looks(page)).board === null);
  await context.close();
}
{
  const { context, page, shot } = await open({ hash: '#/casa', query: '?hoy=2026-06-10&hora=15', save: { casa: ['mimos', 'cielo', 'taza', 'pez', 'luz', 'caja'] } });
  await touch(page, 296, 140); await page.waitForTimeout(500);
  check('by day there is no building', !(await near(page, '.facade')));
  await touch(page, 307, 303); await page.waitForTimeout(600);
  check('the page on the wall shows a board with its corners crossed', await near(page, '.page') > 180);
  await shot('pagina');
  await touch(page, 180, 700); await page.waitForTimeout(500);
  check('and goes back', !(await near(page, '.page')));
  await touch(page, 120, 300); await page.waitForTimeout(600);
  const draw = async (x, y) => { await touch(page, 180 + (x + 8.2 - 58) * 2.697, 373 + (y + 8.2 - 42) * 2.697); await page.waitForTimeout(260); };
  const at = { mimos: [9, 38], cielo: [24, 28], taza: [60, 13], pez: [36, 10], luz: [14, 14], caja: [48, 28] };
  for (const id of ['pez', 'taza', 'cielo', 'mimos', 'cielo', 'luz', 'taza', 'pez']) await draw(...at[id]);
  await page.waitForTimeout(900);
  check('touching the drawings in another order is nothing, and the frame stays', !(await looks(page)).found.length && await near(page, '.frame') > 250);
  for (const id of ['mimos', 'cielo', 'taza', 'pez']) await draw(...at[id]);
  check('in the order of the books it is', await until(async () => (await looks(page)).found.join() === 'flores'));
  check('and the chosen cat has them on', await until(() => has(page, '.casa .look[src]'), 8000));
  await page.waitForTimeout(900);
  await shot('flores');
  await context.close();
}

// ---- the small cupboard on the wall, and the fish in it
{
  const { context, page, shot } = await open({ hash: '#/casa', query: '?hoy=2026-06-10&hora=22', size: [360, 640], next: 2 });
  await shot('alacena-pared');
  await touch(page, 192, 305); await page.waitForTimeout(900);
  check('the cupboard comes near', await near(page, '.safe') > 200, String(await near(page, '.safe')));
  check('its wheels are for a finger, at 0', await page.evaluate(() => { const w = [...document.querySelectorAll('.casa .wheel')]; return w.length === 3 && w.every((e) => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && e.textContent === '0'; }); }));
  const turn = async (i, times) => { for (let k = 0; k < times; k++) { await touch(page, 46 + 60 + i * 74, 398); await page.waitForTimeout(110); } };
  const digits = () => page.evaluate(() => [...document.querySelectorAll('.casa .wheel b')].map((e) => e.textContent).join(''));
  await turn(0, 2); await turn(1, 3); await turn(2, 4);
  await page.waitForTimeout(900);
  check('another combination is nothing, and nothing says so', (await digits()) === '234' && !(await looks(page)).found.length && await near(page, '.safe') > 200 && !(await has(page, '.safe.open')), await digits());
  await shot('alacena-cerca');
  await turn(0, 2); await turn(1, 8);
  check('two of the three are not enough, and a wheel goes round after 9', (await digits()) === '414' && !(await looks(page)).found.length, await digits());
  await touch(page, 180, 700); await page.waitForTimeout(500);
  await touch(page, 192, 305); await page.waitForTimeout(700);
  check('it goes back and stays as it was left', (await digits()) === '414', await digits());
  await turn(2, 8);
  check('how many of each there are in the room opens it', await until(async () => (await looks(page)).found.join() === 'peces') && await has(page, '.safe.open'), await digits());
  await page.waitForTimeout(700);
  await shot('alacena-abierta');
  check('and it goes back to the wall', await until(async () => !(await near(page, '.safe'))));
  await home(page);
  check('home tells about the confetti', /pececitos/.test(await told(page)));
  await page.evaluate(() => { location.hash = '#/casa'; });
  await page.waitForSelector('.casa-room.ready', { timeout: 30000 }); await page.waitForTimeout(600);
  await touch(page, 192, 305); await page.waitForTimeout(900);
  check('another day it is still open', await has(page, '.safe.near.open'));
  await context.close();
}
for (const [party, theme] of [['peces', 'light'], ['peces', 'dark'], [null, 'light']]) {
  const { context, page, shot } = await open({ hash: '#/play/2', next: 2, theme, save: { looks: { found: ['peces'], party } } });
  const { n, sol } = await page.evaluate(async () => { const v = `/v/${document.querySelector('meta[name="build"]').content}/js/levels.js`; const l = await (await import(v)).levelByNumber(2); return { n: Math.sqrt(document.querySelectorAll('.cell').length), sol: l.solution }; });
  for (let r = 0; r < n; r++) { await doubleTap(page, r * n + sol[r]); await page.waitForTimeout(140); }
  check(`a win throws ${party ? 'fish' : 'paper'} (${theme})`, await until(() => page.evaluate((p) => window.__michisFx.lastBurst > 0 && window.__michisFx.paper === p, party ? 'fish' : 'conf')), await page.evaluate(() => window.__michisFx));
  await page.waitForTimeout(450);
  await shot(`confeti-${party ?? 'papel'}-${theme}`);
  await context.close();
}
{
  const { context, page, shot } = await open({ save: { looks: { found: ['peces'], party: 'peces' } } });
  await settings(page);
  await shot('ajustes-pececitos');
  await page.locator('.looks .toggle').tap();
  check('the fish come off in settings', (await looks(page)).party === null);
  await context.close();
}

// ---- the quilt on every size, with crosses and cats, in both themes
const packs = ['campaign', 'endless-0'].flatMap((f) => JSON.parse(readFileSync(new URL(`../public/levels/${f}.json`, import.meta.url), 'utf8')).levels);
for (const [size, level] of [5, 7, 8, 9, 10].map((n) => [n, packs.findIndex((l, i) => i && l.n === n) + 1])) for (const theme of ['light', 'dark']) {
  const { context, page, shot } = await open({ hash: `#/play/${level}`, next: level, theme, save: { looks: { found: ['colcha', 'mono'], board: 'colcha', wear: 'mono' } } });
  const n = await page.evaluate(() => Math.sqrt(document.querySelectorAll('.cell').length));
  const sol = await page.evaluate(async (level) => { const v = `/v/${document.querySelector('meta[name="build"]').content}/js/levels.js`; return (await (await import(v)).levelByNumber(level)).solution; }, level);
  for (const r of [0, 2]) { await doubleTap(page, r * n + sol[r]); await page.waitForTimeout(150); }
  const free = [n + ((sol[1] + 2) % n), 3 * n + ((sol[3] + 1) % n), 4 * n + ((sol[4] + 3) % n), 4 * n + ((sol[4] + 1) % n)];
  for (const i of free) { await tapCell(page, i); await page.waitForTimeout(340); }
  await page.waitForTimeout(700);
  const s = await page.evaluate((free) => {
    const board = document.querySelector('.board'); const b = board.getBoundingClientRect();
    const x = document.querySelectorAll('.cell')[free[0]].querySelector('.sx'); const f = document.querySelector('.fabric');
    return { quilted: board.classList.contains('quilted'), cats: board.querySelectorAll('.cat').length, worn: board.querySelectorAll('.wear').length + document.querySelectorAll('.cat-strip .wear').length, xs: board.querySelectorAll('.sx').length, pic: x && getComputedStyle(x).backgroundImage !== 'none', fabric: !!f, inside: b.left >= 0 && b.right <= innerWidth, anims: document.getAnimations().map((a) => a.effect.target).filter((e) => !e.closest('.cat')).map((e) => e.className) }; // a cat may twitch an ear
  }, free);
  check(`quilt ${n}x${n} ${theme}: crosses, cats, nothing on them and nothing moving`, n === size && s.quilted && s.fabric && s.cats === 2 && s.worn === 0 && s.xs === 4 && s.pic && s.inside && !s.anims.length, s);
  await shot(`colcha-${n}-${theme}`);
  await context.close();
}
{
  const { context, page } = await open({ hash: '#/play/12', next: 12, save: { looks: { found: ['colcha'], board: null } } });
  check('without it the board is the plain one', !(await has(page, '.quilted, .fabric')));
  await context.close();
}

// ---- the colour of a name, as a friend sees it
{
  const call = async (method, path, body) => { const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const ana = (await call('POST', '/api/players', { name: 'Ana' })).json;
  const beto = (await call('POST', '/api/players', { name: 'Beto' })).json;
  await call('POST', '/api/friends', { token: beto.token, invite: ana.invite });
  for (const bad of ['fucsia', '#ff0000', 'red;background:url(x)', '__proto__', 5, {}]) check(`the server says no to ${JSON.stringify(bad)}`, (await call('PATCH', '/api/players/me', { token: ana.token, nameColor: bad })).status === 400);
  const { context, page } = await open({ save: { player: { id: ana.id, token: ana.token, name: 'Ana' }, looks: { found: ['color'], name: 'rosa' } } });
  await settings(page);
  await page.locator('.looks .dot').nth(4).tap(); // verde
  const seen = () => call('GET', `/api/friends?token=${beto.token}`).then((r) => r.json.friends[0].nameColor);
  check('a colour chosen in settings gets to the server', await until(async () => (await seen()) === 'verde', 5000), String(await seen()));
  await context.close();
  const friend = await open({ save: { player: { id: beto.id, token: beto.token, name: 'Beto' } } });
  await friend.page.evaluate(() => { location.hash = '#/friends'; });
  await friend.page.waitForSelector('.member .nc');
  const rows = await friend.page.evaluate(() => [...document.querySelectorAll('.friend-list .name')].map((e) => [e.textContent, !!e.querySelector('.nc-verde')]));
  check('and the friend sees it, on that name only', JSON.stringify(rows.sort()) === JSON.stringify([['Ana', true], ['Beto (vos)', false]]), rows);
  await friend.shot('amigos');
  await friend.context.close();
}

check('no errors in the console', !errors.length, errors);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
