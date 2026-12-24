// Extra feature checks: hint, auto stitches, resume, daily, challenge, offline friends, service worker.
import { chromium, BASE, cellCenter, tapCell, doubleTap, settled, quietInstall } from './lib.mjs';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
await quietInstall(page); // the install helper stays quiet (standalone) except in its own checks below
page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
const nOf = () => page.evaluate(() => +getComputedStyle(document.querySelector('.board')).getPropertyValue('--n'));
const solve = async (level) => { const n = level.n; for (let r = 0; r < n; r++) { const i = r * n + level.solution[r]; await doubleTap(page, i); } };

try {
  await page.goto(BASE + '/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.home');
  const camp = await page.evaluate(async () => (await (await fetch(V('/levels/campaign.json'))).json()).levels);

  // theme: Oscuro sets data-theme=dark and survives a reload; Automático follows the system
  const themeOf = () => page.evaluate(() => document.documentElement.dataset.theme);
  check('Automático follows the system (light here)', (await themeOf()) === 'light');
  await page.click('.gear'); await page.waitForSelector('.seg');
  await page.click('.seg >> text=Oscuro');
  check('choosing Oscuro sets data-theme=dark', (await themeOf()) === 'dark');
  // the status bar continues the screen under it: the cat's room (dark version) on home, the plain background elsewhere
  const bar = () => page.getAttribute('meta[name="theme-color"]', 'content');
  check('theme-color meta follows the theme, in the colour of the room on home', (await bar()) === '#415b78', await bar());
  await page.reload(); await page.waitForSelector('.home');
  check('Oscuro persists after reload', (await themeOf()) === 'dark');
  await page.evaluate(() => { location.hash = '#/collection'; }); await page.waitForSelector('.skin-grid'); await page.waitForTimeout(200);
  check('theme-color is the plain dark background outside home', (await bar()) === '#1C1A2B', await bar());
  await page.goto(BASE + '/#/home'); await page.waitForSelector('.home'); await settled(page);
  await page.click('.gear'); await page.waitForSelector('.seg');
  await page.click('.seg >> text=Automático');
  check('back to Automático returns to light', (await themeOf()) === 'light');

  // background music: a toggle after Vibración, off by default, saved
  const musicIn = () => page.locator('.sheet label.toggle', { hasText: 'Música de fondo' }).locator('input');
  const labels0 = await page.locator('.sheet label.toggle > span:first-child').allTextContents();
  check('Música de fondo comes right after Vibración', labels0.indexOf('Música de fondo') === labels0.indexOf('Vibración') + 1, labels0.join(','));
  check('Música de fondo is off by default', !(await musicIn().isChecked()));
  await musicIn().evaluate((el) => el.click());
  check('turning it on is saved', (await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).settings.music)) === true);
  await page.reload(); await page.waitForSelector('.home');
  await page.click('.gear'); await page.waitForSelector('.seg');
  check('Música de fondo persists after reload', await musicIn().isChecked());
  await musicIn().evaluate((el) => el.click());
  check('turning it off is saved', (await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).settings.music)) === false);
  await page.mouse.click(200, 60); await page.waitForTimeout(400);

  // teaching hint: overlay + bubble + ghost move; "Hacerlo" is one undo step; doing the move resolves it
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const n = await nOf();
  const hintsSaved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('michis.v1')).boards['n:1'] || {}).hints);
  const overlay = () => page.locator('.hint-layer').count();
  const marksNow = () => page.evaluate(() => [...document.querySelectorAll('.cell')].map((c) => (c.querySelector('.cat:not(.leaving)') ? 'C' : c.querySelector('.st:not(.leaving)') ? 'x' : '.')).join(''));
  const solCell = camp[0].solution[1] + n; // level 1: the single-cell colour sits in row 1
  await page.click('button[aria-label="Pista"]');
  await page.waitForTimeout(500);
  check('hint shows overlay, bubble with text and Hacerlo, and a ghost cat', (await overlay()) === 1 && (await page.locator('.hint-bubble p').innerText()).length > 5 && (await page.locator('.hint-bubble .go').count()) === 1 && (await page.locator('.hg.cat').count()) === 1);
  check('hint dims cells outside the evidence', (await page.locator('.hint-layer .hs').count()) >= n * n - 3);
  check('hint counter counts the shown hint', (await hintsSaved()) === 1);
  check('hint changes nothing on the board by itself', (await marksNow()) === '.'.repeat(n * n));
  await page.click('button[aria-label="Pista"]'); // pressing again = Hacerlo
  await page.waitForTimeout(500);
  const afterDo = await marksNow();
  check('Hacerlo places the hinted cat and clears the overlay', afterDo[solCell] === 'C' && (await overlay()) === 0 && (await page.locator('.hint-bubble').count()) === 0, afterDo);
  check('Hacerlo does not count as another hint', (await hintsSaved()) === 1);
  await page.click('button[aria-label="Deshacer"]');
  await page.waitForTimeout(300);
  check('undo reverts Hacerlo as one step', (await marksNow()) === '.'.repeat(n * n));
  await page.click('button[aria-label="Pista"]');
  await page.waitForTimeout(400);
  await page.click('.hint-bubble .go'); // the button in the bubble does the same
  await page.waitForTimeout(400);
  check('the bubble button also applies it', (await marksNow())[solCell] === 'C');
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(300);
  await page.click('button[aria-label="Pista"]'); await page.waitForTimeout(400);
  await doubleTap(page, solCell); await page.waitForTimeout(500);
  check('doing the hinted move yourself resolves the hint', (await overlay()) === 0 && (await marksNow())[solCell] === 'C');
  check('each shown hint increments the counter once (3 shown so far)', (await hintsSaved()) === 3);
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(300);
  await page.click('button[aria-label="Pista"]'); await page.waitForTimeout(400);
  await tapCell(page, 0); await page.waitForTimeout(400);
  check('any other move just dismisses the hint', (await overlay()) === 0 && (await marksNow())[0] === 'x' && (await marksNow())[solCell] === '.');
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(300);
  await page.click('button[aria-label="Pista"]'); await page.waitForTimeout(400);
  await page.click('.hint-bubble .x'); await page.waitForTimeout(200);
  check('the close button dismisses the hint', (await overlay()) === 0 && (await marksNow()) === '.'.repeat(n * n));
  // a wrong cat is flagged first
  await doubleTap(page, 0); await page.waitForTimeout(300);
  await page.click('button[aria-label="Pista"]'); await page.waitForTimeout(400);
  check('a misplaced cat is flagged before anything else', (await page.locator('.hint-bubble p').innerText()).includes('no va'), await page.locator('.hint-bubble p').innerText());
  await page.click('.hint-bubble .go'); await page.waitForTimeout(400);
  check('Hacerlo removes the misplaced cat', (await marksNow()) === '.'.repeat(n * n));
  while (await page.locator('button[aria-label="Deshacer"]:not([disabled])').count()) { await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(150); }
  check('board is empty again after undoing everything', (await marksNow()) === '.'.repeat(n * n));

  // resume: partial board survives leaving the level
  await doubleTap(page, 12);
  await page.click('button[aria-label="Volver"]');
  await page.waitForSelector('.home');
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  await page.waitForTimeout(300);
  check('board state resumes after leaving', (await page.locator('.cell .cat').count()) === 1);

  // auto stitches option
  await page.evaluate(async () => (await import(V('/js/storage.js'))).setSetting('autoX', true));
  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page);
  await page.click('button[aria-label="Borrar"]'); await page.click('.popover .btn.primary'); await page.waitForTimeout(300);
  await doubleTap(page, 12);
  await page.waitForTimeout(300);
  const auto = await page.locator('.cell .st.auto').count();
  check('cruces automáticas stitches row, column, region, neighbours', auto >= 8, `auto=${auto}`);
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(300);
  check('auto stitches undo together with the cat', (await page.locator('.cell .cat:not(.leaving), .cell .st.auto:not(.leaving)').count()) === 0);

  // daily: solve, share button, history
  await page.evaluate(() => { location.hash = '#/daily'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const dl = await page.evaluate(async () => { const m = await import(V('/js/levels.js')); return m.dailyLevel(); });
  await page.evaluate(async () => (await import(V('/js/storage.js'))).setSetting('autoX', false));
  await solve(dl);
  await page.waitForSelector('.sheet h2', { timeout: 10000 }).catch(async (e) => { await page.screenshot({ path: 'shots/dbg-daily.png' }); throw e; });
  const labels = await page.locator('.sheet .btn').allTextContents();
  check('daily win offers Compartir resultado', labels.includes('Compartir resultado'), labels.join(','));
  const day = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('michis.v1')).daily));
  check('daily result stored in history', day.length === 1, day.join(','));

  // challenge flow
  await page.goto(BASE + '/?reto=1&t=1500&de=Ana');
  await page.waitForSelector('.sheet h2');
  const lead = await page.textContent('.sheet .lead');
  check('challenge sheet names the challenger', /Ana resolvió el nivel 1 en 0:01/.test(lead), lead);
  await page.click('.sheet .btn.primary');
  await page.waitForSelector('.board .cell'); await settled(page);
  await page.waitForSelector('.sheet', { state: 'detached' }); // its scrim keeps eating taps while it fades out
  if (await page.locator('.cell .cat, .cell .st').count()) { await page.click('button[aria-label="Borrar"]'); await page.click('.popover .btn.primary'); await page.waitForTimeout(300); }
  await solve(camp[0]);
  await page.waitForSelector('.sheet .who', { timeout: 25000 }).catch(async (e) => { await page.screenshot({ path: process.env.HOME + '/.cache/michis-work/dbg.png' }); throw e; });
  const who = await page.textContent('.sheet .who');
  check('challenge win sheet says who won', /Ana/.test(who), who);

  // ---- endless sequence ----
  const lv = (num) => page.evaluate(async (n) => { const m = await import(V('/js/levels.js')); return m.levelByNumber(n); }, num);
  const l61 = await lv(61);
  check('level 61 comes from endless-0', l61.id === 'e0001' && l61.n >= 9, l61.id);
  const l1061 = await lv(1061);
  check('level 1061 is the same base level, transformed', l1061.id === 'e0001.1' && l1061.regions !== l61.regions && l1061.solution.join() !== l61.solution.join());
  check('same number gives the same board', JSON.stringify(await lv(1061)) === JSON.stringify(l1061));

  // ---- back navigation: next level replaces the entry, so the phone's back goes home ----
  await page.goto(BASE + '/#/home'); await page.waitForSelector('.btn.primary');
  await page.click('.btn.primary'); await page.waitForSelector('.board .cell'); await settled(page);
  const playNum = parseInt(page.url().split('#/play/')[1], 10);
  if (await page.locator('.cell .cat, .cell .st').count()) { await page.click('button[aria-label="Borrar"]'); await page.click('.popover .btn.primary'); await page.waitForTimeout(300); }
  // errors: every cat off the solution counts, and neither Borrar, a reload nor taking it out forgets it
  const played = await lv(playNum);
  const wrong = (played.solution[0] + 1) % played.n;
  await doubleTap(page, wrong); await page.waitForTimeout(400);
  await page.click('button[aria-label="Borrar"]'); await page.click('.popover .btn.primary'); await page.waitForTimeout(600);
  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page);
  await doubleTap(page, wrong); await page.waitForTimeout(400);
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(400);
  await solve(played);
  await page.waitForSelector('.sheet .btn.primary', { timeout: 10000 }); await page.waitForTimeout(600);
  const seen = await page.evaluate(() => { const q = (s) => document.querySelector(`.sheet .stat.${s}`); return { hints: q('hints').querySelector('b').textContent, good: q('hints').classList.contains('zero'), errors: q('errors').querySelector('b').textContent, bad: !q('errors').classList.contains('zero'), label: document.querySelector('.sheet .win-stats').getAttribute('aria-label'), title: document.querySelector('.sheet h2').textContent, crown: !!document.querySelector('.sheet .crown-big, .sheet .crown-line'), stored: JSON.parse(localStorage.getItem('michis.v1')).progress.best }; });
  check('the win sheet shows 0 hints (as good news) and the 2 misplaced cats', seen.hints === '0' && seen.good && seen.errors === '2' && seen.bad && /Sin pistas, con 2 errores\.$/.test(seen.label), JSON.stringify(seen));
  check('with errors there is no crown, neither shown nor stored', !seen.crown && /Resuelto/.test(seen.title) && seen.stored[playNum].errors === 2 && seen.stored[playNum].crown === false);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.click('.sheet .btn.primary');
  await page.waitForFunction((n) => location.hash === `#/play/${n}`, playNum + 1);
  await page.goBack(); await page.waitForTimeout(500);
  check('phone back after "next level" returns home, not to the previous level', new URL(page.url()).hash === '#/home', page.url());
  await page.click('.btn.primary'); await page.waitForSelector('.board .cell');
  await page.click('.topbar button[aria-label="Volver"], header button[aria-label="Volver"]'); await page.waitForTimeout(500);
  check('in-app back returns home', new URL(page.url()).hash === '#/home', page.url());
  // home is the root again: nothing of the app is stacked behind it, so the phone's back leaves the app
  const depth = await page.evaluate(() => (history.state && history.state.d) || 0);
  check('home sits at the root of the app stack', depth === 0, String(depth));

  // ---- streak: once per day, consecutive days, resets after a gap ----
  const streakCall = (day) => page.evaluate(async (d) => { const m = await import(V('/js/storage.js')); return m.touchStreak(d); }, day);
  const a1 = await streakCall('2031-01-01'); const a2 = await streakCall('2031-01-01'); const a3 = await streakCall('2031-01-02'); const a4 = await streakCall('2031-01-05');
  check('streak counts once per day, +1 next day, resets after a gap', a1.cur === 1 && a1.extended && !a2.extended && a2.cur === 1 && a3.cur === 2 && a4.cur === 1, JSON.stringify([a1, a2, a3, a4]));
  await page.evaluate(async () => { const m = await import(V('/js/storage.js')); m.get().streak = { cur: 0, best: 0, last: null }; m.save(); });

  await page.goto(BASE + '/#/home'); await page.waitForSelector('.home');

  // ---- migration: 28 solved old c-ids -> Nivel 29, skins kept, old boards dropped ----
  await page.evaluate(() => {
    const solved = {}; for (let i = 1; i <= 28; i++) solved[`c${String(i).padStart(3, '0')}`] = { ms: 50000, hints: 0 };
    localStorage.setItem('michis.v1', JSON.stringify({ progress: { solved }, boards: { c030: { marks: '0', ms: 1, hints: 0 } }, skin: 'naranja', daily: {} }));
  });
  await page.reload(); await page.waitForSelector('.home');
  const big = await page.textContent('.level-no b');
  const mig = await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')));
  check('old save with 28 solved levels migrates to Nivel 29', big.trim() === '29', big);
  check('migration keeps the chapter skin and drops old boards', mig.unlocked.includes(1) && !mig.boards.c030 && mig.progress.solved === undefined);

  // ---- milestone badge at level 10, streak line, counter ----
  await page.evaluate(async () => { const m = await import(V('/js/storage.js')); m.get().progress.next = 10; m.get().streak = { cur: 0, best: 0, last: null }; m.save(); });
  await page.reload(); await page.waitForSelector('.home');
  check('home continues at the current level', (await page.textContent('.level-no b')).trim() === '10');
  await page.click('.home-actions >> text=Jugar'); await page.waitForSelector('.board .cell'); await settled(page);
  await solve(await lv(10));
  await page.waitForSelector('.sheet .tenth', { timeout: 10000 });
  check('level 10 shows the milestone badge', /¡Nivel 10!/.test(await page.textContent('.sheet .tenth')));
  await page.waitForTimeout(900);
  check('win sheet counts the level up to 11', (await page.textContent('.sheet .lvl-count b')).trim() === '11');
  check('first solve of the day shows the streak line', /Racha: 1 día/.test(await page.textContent('.sheet .streak-line')));
  const clean = await page.evaluate(() => ({ title: document.querySelector('.sheet h2').textContent, zeros: document.querySelectorAll('.sheet .stat.zero').length, line: (document.querySelector('.sheet .crown-line') || {}).textContent, best: Object.values(JSON.parse(localStorage.getItem('michis.v1')).progress.best).pop() }));
  check('a win without hints or errors is perfect and gives a crown', /Perfecto/.test(clean.title) && clean.zeros === 2 && /corona/.test(clean.line || '') && clean.best.crown === true, JSON.stringify(clean));
  check('solving persists the next level', (await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).progress.next)) === 11);
  await page.click('.sheet >> text=Volver'); await page.waitForSelector('.home'); await settled(page);
  check('home shows Nivel 11 after solving', (await page.textContent('.level-no b')).trim() === '11');

  // ---- friends nudge on home ----
  const post = async (p, b, m = 'POST') => (await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
  const me = await post('/api/players', { name: 'Yo' });
  const ana = await post('/api/players', { name: 'Ana' });
  await post('/api/friends', { token: ana.token, invite: me.invite });
  await post('/api/players/me', { token: ana.token, levelsDone: 140 }, 'PATCH');
  await page.evaluate(async (p) => { const m = await import(V('/js/storage.js')); m.setPlayer(p); }, { id: me.id, token: me.token, name: 'Yo' });
  await page.reload(); await page.waitForSelector('.nudge:not([hidden])', { timeout: 8000 });
  const nudgeText = await page.textContent('.nudge');
  check('home nudges about the friend ahead', /Te faltan 131 para pasar a Ana/.test(nudgeText), nudgeText);
  await page.evaluate(async () => { const m = await import(V('/js/storage.js')); m.setPlayer(null); m.setNudge(null); m.setFriends(null); });

  // offline friends: API unreachable shows a clear message
  await page.evaluate(async () => (await import(V('/js/storage.js'))).setPlayer({ id: 'x', token: 'y', name: 'Test' }));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(BASE + '/#/friends'); await page.reload();
  await page.waitForSelector('text=No hay conexión', { timeout: 15000 });
  check('friends shows an offline message with retry', (await page.locator('text=Reintentar').count()) === 1);
  await page.unroute('**/api/**');

  // ---- install helper ----
  const seed = (state) => page.evaluate((st) => localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 1, best: {}, migrated: true }, ...st })), state);
  const installState = () => page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).install || {});
  const home = async () => { await page.goto(BASE + '/#/home'); await page.reload(); await page.waitForSelector('.home'); };
  const sheetOpen = () => page.locator('.install-sheet').count();
  const DAY = 24 * 3600 * 1000;
  await seed({ progress: { next: 3, best: {}, migrated: true } }); await home(); await page.waitForTimeout(1300);
  check('installed (standalone): no install pill and no sheet', (await page.locator('.install-pill').count()) === 0 && (await sheetOpen()) === 0);
  await page.evaluate(() => sessionStorage.setItem('browserMode', '1'));
  await seed({}); await home(); await page.waitForTimeout(1300);
  check('browser: home shows the install pill', (await page.locator('.install-pill').count()) === 1);
  check('browser: no auto sheet before the first solved level', (await sheetOpen()) === 0);
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  await solve(camp[0]);
  await page.waitForSelector('.sheet .btn.ghost', { timeout: 10000 }); await page.waitForTimeout(500);
  check('no install sheet while the win sheet is up', (await sheetOpen()) === 0);
  await page.click('.sheet >> text=Volver'); await page.waitForSelector('.home');
  await page.waitForSelector('.install-sheet', { timeout: 4000 }).catch(() => {});
  check('install sheet auto-opens when back home after the first win', (await sheetOpen()) === 1);
  await page.click('.install-sheet .actions .btn:last-child'); await page.waitForTimeout(500);
  check('dismissing closes the sheet and records the time', (await sheetOpen()) === 0 && Date.now() - (await installState()).last < 60000);
  await home(); await page.waitForTimeout(1300);
  check('it does not open again on the next home load', (await sheetOpen()) === 0);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.install.last = Date.now() - 2 * 86400000; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await home(); await page.waitForTimeout(1300);
  check('still quiet 2 days later', (await sheetOpen()) === 0);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.install.last = Date.now() - 4 * 86400000; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await home(); await page.waitForSelector('.install-sheet', { timeout: 4000 }).catch(() => {});
  check('opens again after 3+ days', (await sheetOpen()) === 1);
  check('without a prompt event the sheet gives menu instructions', /menú/.test(await page.textContent('.install-sheet')));
  await page.click('.install-sheet >> text=Entendido'); await page.waitForTimeout(500);
  // simulated beforeinstallprompt: "Instalar" calls prompt()
  await seed({ progress: { next: 3, best: {}, migrated: true }, install: { last: Date.now(), done: false } }); await home();
  await page.evaluate(() => {
    window.__prompted = 0;
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => { window.__prompted++; };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
  await page.click('.install-pill'); await page.waitForSelector('.install-sheet');
  check('with a prompt event the sheet also offers "Ahora no"', /Ahora no/.test(await page.textContent('.install-sheet')));
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.install.last = 0; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.click('.install-sheet >> text=Ahora no'); await page.waitForTimeout(500);
  check('"Ahora no" closes the sheet and stamps the time', (await sheetOpen()) === 0 && Date.now() - (await installState()).last < 60000);
  await page.click('.install-pill'); await page.waitForSelector('.install-sheet');
  check('with a prompt event the sheet offers Instalar', (await page.locator('.install-sheet .btn.primary').textContent()).trim() === 'Instalar');
  await page.click('.install-sheet .btn.primary'); await page.waitForTimeout(400);
  check('Instalar calls the native prompt and remembers the install', (await page.evaluate(() => window.__prompted)) === 1 && (await installState()).done === true);
  await page.waitForTimeout(2200);
  check('the sheet closes after the celebration', (await sheetOpen()) === 0);
  await seed({ progress: { next: 3, best: {}, migrated: true } }); await home();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled'))); await page.waitForTimeout(200);
  check('appinstalled removes the pill', (await page.locator('.install-pill').count()) === 0);
  await page.evaluate(() => sessionStorage.removeItem('browserMode'));

  // ---- cat switching: win card, collection picker, home entry, nothing left in Settings ----
  await seed({ progress: { next: 4, best: {}, migrated: true } }); await home();
  await page.click('.home-actions >> text=Jugar'); await page.waitForSelector('.board .cell'); await settled(page);
  await solve(camp[3]); await page.waitForSelector('.unlock .use-btn', { timeout: 25000 }); await page.waitForTimeout(900);
  const useBtn = page.locator('.unlock .use-btn');
  check('unlocking a cat shows a card with "Usar este michi"', (await useBtn.textContent()).includes('Usar este michi'));
  const ub = await useBtn.boundingBox();
  check('the "Usar este michi" button is at least 44px tall', ub && ub.height >= 44, JSON.stringify(ub));
  await useBtn.click(); await page.waitForTimeout(300);
  check('tapping it uses the cat, keeps the sheet open and shows "En uso"', (await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).skin)) === 'carbon' && (await useBtn.textContent()).includes('En uso') && (await page.locator('.sheet').count()) === 1);
  await page.click('.sheet .btn.primary'); await page.waitForSelector('.board .cell'); await settled(page);
  await doubleTap(page, 0); await page.waitForTimeout(500);
  check('the next level already uses the new cat', (await page.evaluate(() => document.querySelector('.cell .cat:not(.leaving)')?.dataset.skin)) === 'carbon');

  // collection: tap to use, survives a reload; locked ones do nothing; "Nuevo" lives until the visit ends
  await page.goto(BASE + '/#/home'); await page.waitForSelector('.home'); await page.waitForTimeout(600); // leave the board first: its teardown saves state
  await seed({ progress: { next: 11, best: {}, migrated: true }, skin: 'naranja', seen: ['naranja'] }); await home();
  check('home shows the "new" mark while there is an unseen cat', (await page.locator('.swap-badge.fresh .dot').count()) === 1);
  check('the home badge says "Cambiar de michi"', (await page.locator('.swap-badge').getAttribute('aria-label')).startsWith('Cambiar de michi'));
  await page.click('.nap .patch'); await page.waitForSelector('.skin-grid', { timeout: 4000 });
  check('tapping the home cat opens the collection', new URL(page.url()).hash === '#/collection');
  check('collection is titled "Elegí tu michi"', (await page.textContent('.topbar h2')) === 'Elegí tu michi');
  check('unlocked cats are buttons; unseen ones carry "Nuevo"', (await page.locator('button.skin:not(.locked)').count()) === 3 && (await page.locator('.skin .new-tag').count()) === 2);
  const names = await page.$$eval('.skin:not(.locked) b', (e) => e.map((x) => x.textContent));
  await page.locator('button.skin:not(.locked)').nth(1).click(); await page.waitForTimeout(300);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')));
  check('tapping an unlocked cat uses it, marks "En uso"', stored.skin === 'carbon' && (await page.locator('.skin.on').count()) === 1 && (await page.locator('.skin.on').textContent()).includes('En uso'), `${names} ${stored.skin}`);
  await page.locator('button.skin.locked').first().click(); await page.waitForTimeout(150);
  check('tapping a locked cat changes nothing', (await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).skin)) === 'carbon');
  await page.reload(); await page.waitForSelector('.skin-grid');
  check('the chosen cat survives a reload', (await page.locator('.skin.on b').textContent()) === names[1]);
  await page.click('header button[aria-label="Volver"]'); await page.waitForSelector('.home'); await page.waitForTimeout(400);
  check('after visiting the collection the "new" mark is gone from home', (await page.locator('.swap-badge.fresh').count()) === 0);
  await page.click('.swap-badge'); await page.waitForSelector('.skin-grid');
  check('the home badge opens the collection too', new URL(page.url()).hash === '#/collection');
  await page.goto(BASE + '/#/home'); await page.waitForSelector('.home'); await page.click('.gear'); await page.waitForSelector('.seg');
  check('Settings no longer has a cat picker', (await page.locator('.skin-pick').count()) === 0 && !(await page.locator('.sheet').textContent()).includes('Tu michi'));
  await page.evaluate(() => document.querySelectorAll('.sheet-back').forEach((n) => n.remove()));

  // service worker precaches and serves offline
  await page.goto(BASE + '/#/home');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload(); await page.waitForTimeout(800);
  await context.setOffline(true);
  await page.reload(); await page.waitForSelector('.home .wordmark', { timeout: 8000 });
  check('app loads offline through the service worker', true);
  await context.setOffline(false);
  check('no console errors (excluding the blocked API on purpose)', errors.filter((e) => !/Failed to load resource|ERR_FAILED|net::/.test(e)).length === 0, errors.join(' | '));
} catch (e) {
  console.log('FAIL  unexpected', e.message);
  results.push(false);
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
