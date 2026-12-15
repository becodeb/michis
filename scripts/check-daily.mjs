// The daily challenge among friends (T36): BASE=http://localhost:3000 NODE_PATH=/tmp/pw/node_modules node scripts/check-daily.mjs
// Three real players on the local server: me (the browser), Ana (0:05, unbeatable) and Beto (10:00). Checks the home invitation
// before I play, a win sheet that does not wait for the network, the "Hoy entre amigos" block and the friends "Hoy" ranking.
import { chromium, BASE, doubleTap, settled, quietInstall } from './lib.mjs';
import fs from 'node:fs';

// It creates real players (Yo, Ana, Beto) through the API: only ever against a local server, never production.
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error(`check-daily creates players: run it against a local server, not ${BASE}`); process.exit(2); }

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const SHOTS = process.env.SHOTS || '/tmp/pw/shots';
fs.mkdirSync(SHOTS, { recursive: true });

const post = async (p, b, m = 'POST') => (await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
await quietInstall(page);
await page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto(BASE + '/');
  await page.waitForSelector('.home');
  const today = await page.evaluate(async () => (await import(V('/js/levels.js'))).todayStr());
  const me = await post('/api/players', { name: 'Yo' });
  const ana = await post('/api/players', { name: 'Ana' });
  const beto = await post('/api/players', { name: 'Beto' });
  await post('/api/friends', { token: ana.token, invite: me.invite });
  await post('/api/friends', { token: beto.token, invite: me.invite });
  await post('/api/daily', { token: ana.token, date: today, ms: 5000, hints: 0 });
  await post('/api/daily', { token: beto.token, date: today, ms: 600000, hints: 0 });
  await page.evaluate(async (p) => { (await import(V('/js/storage.js'))).setPlayer(p); }, { id: me.id, token: me.token, name: 'Yo' });

  // home, before I play: the invitation, from the friends the home fetch brought
  await page.reload();
  await page.waitForSelector('.daily-line:not([hidden])', { timeout: 10000 });
  check('home invites me before I play', (await page.textContent('.daily-line')) === 'Ana hizo 0:05 · ¿le ganás?', await page.textContent('.daily-line'));
  check('and the invitation stands out', await page.locator('.btn.has-invite .daily-line.invite').count() === 1);
  await page.screenshot({ path: `${SHOTS}/t36-home.png` });

  // the daily: the friends answer is held back 3.5 s, the sheet must not wait for it
  let answered = 0;
  await page.route('**/api/friends?*', async (route) => { await new Promise((r) => setTimeout(r, 3500)); answered = Date.now(); await route.continue(); });
  await page.evaluate(() => { location.hash = '#/daily'; });
  await page.waitForSelector('.board .cell'); await settled(page);
  const level = await page.evaluate(async () => (await import(V('/js/levels.js'))).dailyLevel());
  await page.waitForTimeout(6500); // the timer runs: my time must be slower than Ana's 0:05
  for (let r = 0; r < level.n; r++) await doubleTap(page, r * level.n + level.solution[r]);
  await page.waitForSelector('.sheet .win-stats', { timeout: 25000 });
  const sheetAt = Date.now();
  check('the win sheet opens before the friends answer', answered === 0, `answered=${answered}`);
  check('the block is there at once, already with the right headline (cache + my time)', /Vas 2\.º de 3 · Ana hizo 0:05/.test(await page.textContent('.sheet .rank-block')), await page.textContent('.sheet .rank-block'));
  await page.waitForFunction(() => document.querySelectorAll('.sheet .rank-row').length === 3, null, { timeout: 5000 });
  const rows = await page.locator('.sheet .rank-row .name').allTextContents();
  check('the list is Ana, me, Beto', rows.join('|') === 'Ana|Yo (vos)|Beto', rows.join('|'));
  await page.waitForTimeout(3800);
  check('after the answer the block is updated in place and says who I passed', (await page.textContent('.sheet .rank-block')).includes('¡Le ganaste a Beto!'), await page.textContent('.sheet .rank-block'));
  check('the daily time reached the server', ((await (await fetch(`${BASE}/api/friends?token=${me.token}&date=${today}`)).json()).me.daily || {}).ms > 5000);
  await page.screenshot({ path: `${SHOTS}/t36-win.png` });
  await page.unroute('**/api/friends?*');

  // the friends screen: the Hoy ranking, same order
  await page.click('.sheet >> text=Volver');
  await page.waitForSelector('.home'); await settled(page);
  check('home now says who wins', (await page.textContent('.daily-line')) === 'Gana Ana · 0:05', await page.textContent('.daily-line'));
  await page.evaluate(() => { location.hash = '#/friends'; });
  await page.waitForSelector('.rank-friends .rank-row', { timeout: 10000 });
  const fr = await page.locator('.rank-friends .rank-row .name').allTextContents();
  check('friends has the Hoy ranking: Ana, me, Beto', fr.join('|') === 'Ana|Yo (vos)|Beto', fr.join('|'));
  check('and the main list is still there', (await page.locator('.friend-list .member').count()) === 3);
  await page.waitForTimeout(800); // let the screen transition end
  await page.screenshot({ path: `${SHOTS}/t36-friends.png` });
  check('no console errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.log('FAIL  exception', e.message);
  await page.screenshot({ path: `${SHOTS}/t36-fail.png` }).catch(() => {});
  results.push(false);
}
await browser.close();
console.log(results.every(Boolean) ? 'all checks passed' : 'SOME CHECKS FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
