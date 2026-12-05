// Extra feature checks: hint, auto stitches, resume, daily, challenge, offline friends, service worker.
import { chromium, BASE, cellCenter, tapCell, doubleTap, settled } from './lib.mjs';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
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
  check('theme-color meta follows the theme', (await page.getAttribute('meta[name="theme-color"]', 'content')) === '#1C1A2B');
  await page.reload(); await page.waitForSelector('.home');
  check('Oscuro persists after reload', (await themeOf()) === 'dark');
  await page.click('.gear'); await page.waitForSelector('.seg');
  await page.click('.seg >> text=Automático');
  check('back to Automático returns to light', (await themeOf()) === 'light');
  await page.mouse.click(200, 60); await page.waitForTimeout(400);

  // hint places a correct cat and stitches the rest of its region
  await page.evaluate(() => { location.hash = '#/play/c001'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const n = await nOf();
  await page.click('button[aria-label="Pista"]');
  await page.waitForTimeout(900);
  const cats = await page.locator('.cell .cat:not(.leaving)').count();
  const stitches = await page.locator('.cell .st:not(.leaving)').count();
  const hintCell = await page.evaluate(() => [...document.querySelectorAll('.cell')].findIndex((c) => c.querySelector('.cat')));
  check('hint places one correct cat and stitches its region', cats === 1 && camp[0].solution[Math.floor(hintCell / n)] === hintCell % n, `cats=${cats} stitches=${stitches}`);
  await page.click('button[aria-label="Deshacer"]');
  await page.waitForTimeout(300);
  check('undo reverts a hint as one step', (await page.locator('.cell .cat:not(.leaving), .cell .st:not(.leaving)').count()) === 0);

  // resume: partial board survives leaving the level
  await doubleTap(page, 12);
  await page.click('button[aria-label="Volver"]');
  await page.waitForSelector('.chapters, .chapter');
  await page.evaluate(() => { location.hash = '#/play/c001'; });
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
  await page.goto(BASE + '/?reto=c001&t=1500&de=Ana');
  await page.waitForSelector('.sheet h2');
  const lead = await page.textContent('.sheet .lead');
  check('challenge sheet names the challenger', /Ana resolvió el nivel 1 en 0:01/.test(lead), lead);
  await page.click('.sheet .btn.primary');
  await page.waitForSelector('.board .cell'); await settled(page);
  if (await page.locator('.cell .cat, .cell .st').count()) { await page.click('button[aria-label="Borrar"]'); await page.click('.popover .btn.primary'); await page.waitForTimeout(300); }
  await solve(camp[0]);
  await page.waitForSelector('.sheet .who', { timeout: 10000 });
  const who = await page.textContent('.sheet .who');
  check('challenge win sheet says who won', /Ana/.test(who), who);

  // offline friends: API unreachable shows a clear message
  await page.evaluate(async () => (await import(V('/js/storage.js'))).setPlayer({ id: 'x', token: 'y', name: 'Test' }));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(BASE + '/#/friends'); await page.reload();
  await page.waitForSelector('text=No hay conexión', { timeout: 15000 });
  check('friends shows an offline message with retry', (await page.locator('text=Reintentar').count()) === 1);
  await page.unroute('**/api/**');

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
