// The installed app must keep working while the server is down, however it is down:
//   error   - a CDN answers for the dead server with a 502 page
//   hang    - the request is accepted and never answered
//   refused - nothing listens (also what being offline looks like)
// It starts its own server on PORT (default 3131) with scratch data in DATA_DIR.
// Run: DATA_DIR=<scratch dir> node scripts/check-offline.mjs
import http from 'node:http';
import { spawn } from 'node:child_process';
import { chromium, quietInstall, doubleTap, settled } from './lib.mjs';

const PORT = Number(process.env.PORT || 3131);
const BASE = `http://localhost:${PORT}`;
if (!process.env.DATA_DIR) throw new Error('set DATA_DIR to a scratch directory');

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${extra}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 10000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const v = await fn().catch(() => null); if (v) return v; } return null; };

// ---- the real server, and the ways it can be down ----
let child = null;
process.on('exit', () => child && child.kill());
async function startReal() {
  child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  if (!await until(async () => (await fetch(`${BASE}/health`)).ok)) throw new Error('server did not start');
}
async function stopReal() {
  if (!child) return;
  const gone = new Promise((r) => child.once('exit', r));
  child.kill();
  await gone;
  child = null;
}
let fake = null;
async function startFake(mode) {
  if (mode === 'refused') return;
  fake = http.createServer((req, res) => {
    if (mode === 'hang') return;
    res.writeHead(502, { 'content-type': 'text/html' });
    res.end('<!doctype html><title>Bad gateway</title><h1>Bad gateway</h1>');
  });
  await new Promise((r) => fake.listen(PORT, r));
}
async function stopFake() {
  if (!fake) return;
  fake.closeAllConnections();
  await new Promise((r) => fake.close(r));
  fake = null;
}

const api = async (method, path, body) => (await fetch(BASE + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();

await startReal();
const me = await api('POST', '/api/players', { name: 'Yo' });
const friend = await api('POST', '/api/players', { name: 'Ana' });
await api('POST', '/api/friends', { token: friend.token, invite: me.invite });

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
let page = await context.newPage();
await quietInstall(page);

// first visit with everything fine: the service worker stores the app
await page.goto(`${BASE}/health`); // a page of the same origin without the app, so nothing overwrites the save
await page.evaluate((p) => localStorage.setItem('michis.v1', JSON.stringify({ player: p })), { id: me.id, token: me.token, name: 'Yo' });
await page.goto(BASE);
await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
await page.goto(`${BASE}/#/friends`);
await page.waitForSelector('.friend-list');
check('online: the service worker controls the page', await page.evaluate(() => !!navigator.serviceWorker.controller));
await page.close();

const solve = async (level) => { for (let r = 0; r < level.n; r++) await doubleTap(page, r * level.n + level.solution[r]); };
const levels = (fn, arg) => page.evaluate(`import('/v/' + document.querySelector('meta[name="build"]').content + '/js/levels.js').then((m) => (${fn})(m, ${JSON.stringify(arg)}))`);
const next = () => page.evaluate(() => (JSON.parse(localStorage.getItem('michis.v1')).progress || { next: 1 }).next);

/** Opens the app from scratch, like tapping its icon. */
async function open(hash = '') {
  if (page && !page.isClosed()) await page.close();
  page = await context.newPage();
  await quietInstall(page);
  const t = Date.now();
  await page.goto(`${BASE}/${hash}`, { timeout: 25000 }).catch(() => {});
  await page.waitForSelector('#app .screen', { timeout: 5000 }).catch(() => {});
  return Date.now() - t;
}

for (const mode of ['error', 'hang', 'refused']) {
  await stopReal();
  await startFake(mode);
  const ms = await open();
  const home = await page.locator('.home .btn.primary').count();
  check(`${mode}: the app opens`, home === 1, home ? `${ms} ms` : (await page.locator('body').innerText().catch(() => '')).slice(0, 60));
  if (home) {
    check(`${mode}: it opens quickly`, ms < 6000, `${ms} ms`);
    const num = await page.evaluate(() => parseInt(document.querySelector('.level-no b').textContent, 10));
    await page.click('.home .btn.primary'); await page.waitForSelector('.board .cell'); await settled(page);
    await solve(await levels('(m, n) => m.levelByNumber(n)', num));
    await page.waitForSelector('.sheet .btn.primary', { timeout: 25000 });
    check(`${mode}: a level can be solved and progress is kept`, (await next()) === num + 1, String(await next()));
    await open('#/friends');
    check(`${mode}: friends show the saved list`, (await page.waitForSelector('.offline-note', { timeout: 15000 }).catch(() => null)) !== null);
  }
  await stopFake();
  await startReal();
}

// far into the sequence, and the daily challenge, with the server gone
await stopReal();
await open();
if (await page.locator('.home').count()) {
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress.next = 900; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await open('#/play/900'); await page.waitForSelector('.board .cell', { timeout: 8000 }).catch(() => {});
  check('down: level 900 is playable', (await page.locator('.board .cell').count()) >= 81);
  // both ambients must work with the server gone: every default of Épico (cat G, cross Q, win A) and of Relax (cross I, win C, the rain, the melody) is precached
  // (the open page would write its own copy back when it closes, so a start-up script applies the ambient to the saved game of each new page)
  await context.addInitScript(() => {
    const a = localStorage.getItem('test.ambient');
    if (!a) return;
    try { const d = JSON.parse(localStorage.getItem('michis.v1')) || {}; d.settings = { ...(d.settings || {}), ambient: a }; localStorage.setItem('michis.v1', JSON.stringify(d)); } catch { /* ignore */ }
  });
  for (const ambient of ['epic', 'relax']) {
    await page.evaluate((a) => localStorage.setItem('test.ambient', a), ambient);
    await open('#/play/900'); await page.waitForSelector('.board .cell', { timeout: 8000 }).catch(() => {});
    await page.mouse.click(200, 30);
    const loaded = await until(() => page.evaluate(() => { const a = window.__michisAudio; return a && a.total && Object.keys(a.loaded).length === a.total ? { n: a.total, files: a.files } : null; }), 12000);
    check(`down: ${ambient}: every sound of the ambient decodes from the cache`, !!loaded, loaded ? `${loaded.n} files` : 'not all loaded');
    if (loaded) {
      const want = ambient === 'relax' ? ['x/i-1.mp3', 'win/c.mp3', 'ambient/rain-a.mp3', 'ambient/music-a.mp3'] : ['x/q-1.mp3', 'win/a.mp3'];
      check(`down: ${ambient}: the files are the ambient's defaults`, want.every((f) => loaded.files.includes(f)) && loaded.files.includes('ambient/rain-a.mp3') === (ambient === 'relax') && loaded.files.includes('ambient/music-a.mp3') === (ambient === 'relax'), want.join(' '));
    }
    if (ambient === 'relax') check('down: relax: the rain plays', !!(await until(() => page.evaluate(() => window.__michisAudio.rain.playing), 6000)));
    if (ambient === 'relax') check('down: relax: the music plays', !!(await until(() => page.evaluate(() => window.__michisAudio.music.playing), 6000)));
  }
  await open('#/daily'); await page.waitForSelector('.board .cell', { timeout: 8000 }); await settled(page);
  await page.waitForTimeout(1200); // the server rejects times under one second
  await solve(await levels('(m) => m.dailyLevel()'));
  await page.waitForSelector('.sheet .win-stats', { timeout: 25000 });
  check('down: the daily challenge can be solved', true);
}

// the server comes back: what was played meanwhile reaches the friends list
await startReal();
await open();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const seen = await until(async () => {
  const me2 = (await api('GET', `/api/friends?token=${friend.token}&date=${today}`)).friends[0];
  return me2.levelsDone > 0 && me2.daily ? me2 : null;
}, 15000);
check('back up: offline levels and daily time reach my friends', !!seen, seen ? `${seen.levelsDone} niveles, ${seen.daily.ms} ms` : '');

await browser.close();
await stopReal();
console.log(failed ? `${failed} FAILED` : 'all checks passed');
process.exit(failed ? 1 : 0);
