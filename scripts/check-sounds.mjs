// Browser checks for the sound sets: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/check-sounds.mjs
import { chromium, BASE } from './lib.mjs';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false, serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = []; const bad = []; const sounds = new Map();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
page.on('response', (r) => { const u = new URL(r.url()); if (/\.mp3$/.test(u.pathname)) sounds.set(u.pathname.replace(/^\/v\/[^/]+\//, ''), r.status()); if (r.status() >= 400 && !/favicon|\/api\//.test(u.pathname)) bad.push(`${r.status()} ${u.pathname}`); });
await page.addInitScript(() => {
  window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
  window.__starts = 0;
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__starts++; return orig.apply(this, a); };
});
const ok = (name) => console.log('ok  ', name);

// ---- the game ----
await page.goto(BASE + '/');
await page.waitForSelector('button');
await page.mouse.click(200, 400);
await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
const game = await page.evaluate(() => ({ files: window.__michisAudio.files, loaded: window.__michisAudio.loaded }));
assert.equal(game.files.length, 12, 'defaults: 2 ui + 4 cat + 5 x + 1 win');
for (const f of game.files) assert.equal(sounds.get('sounds/' + f), 200, f);
ok(`game: ${game.files.length} default samples fetched (200) and decoded`);
assert.deepEqual(bad, []);

// ---- the audition page ----
sounds.clear();
await page.goto(BASE + '/sonidos.html');
await page.waitForSelector('.set');
const expected = await page.evaluate(async () => {
  const m = await import(V('/js/sound-sets.js'));
  return [...new Set([m.CAT_SETS.flatMap((s) => m.filesOf('cat', s)), m.X_SETS.flatMap((s) => m.filesOf('x', s)), m.WIN_SETS.flatMap((s) => m.filesOf('win', s))].flat())];
});
await page.mouse.click(200, 30);
await page.waitForFunction((n) => Object.keys(window.__michisAudio.loaded).length >= n, expected.length, { timeout: 10000 });
for (const f of expected) assert.equal(sounds.get('sounds/' + f), 200, f);
const loaded = await page.evaluate(() => window.__michisAudio.loaded);
for (const f of expected) assert.ok(loaded[f] > 0, 'decoded ' + f);
ok(`sonidos: ${expected.length} files of all sets return 200 and decode`);
assert.equal(await page.locator('.set').count(), 4 + 6 + 5);
assert.equal(await page.locator('.set.live').count(), 3);
assert.match(await page.textContent('#summary'), /gatos E, cruces A, ganar A/);
assert.equal(await page.locator('.set.live .pick:visible').count(), 0, 'no "try it" button on what the game already plays');

// buttons play
let before = await page.evaluate(() => window.__starts);
await page.locator('.set[data-kind=cat][data-set=f] .play').click();
await page.waitForFunction((b) => window.__starts > b, before);
ok('cat play button plays');
before = await page.evaluate(() => window.__starts);
await page.locator('.set[data-kind=win][data-set=c] .play').click();
await page.waitForTimeout(900);
assert.equal(await page.evaluate(() => window.__starts), before + 1);
ok('win play button plays only the jingle, no cat on top');

// drag over the strip: one play per tile, none twice
const strip = page.locator('.set[data-kind=x][data-set=f] .strip');
await strip.scrollIntoViewIfNeeded();
const r = await strip.boundingBox();
before = await page.evaluate(() => window.__starts);
await page.mouse.move(r.x + 3, r.y + r.height / 2);
await page.mouse.down();
await page.waitForTimeout(150);
for (let step = 0; step <= 40; step++) await page.mouse.move(r.x + 3 + (r.width - 6) * (step / 40), r.y + r.height / 2);
await page.mouse.up();
const after = await page.evaluate(() => window.__starts);
assert.equal(after - before, 8, 'one play per tile');
assert.equal(await page.locator('.set[data-kind=x][data-set=f] .t.on').count(), 8);
ok('dragging the strip plays once per tile (8) and draws 8 X');

// pick sets for this device
await page.locator('.set[data-kind=cat][data-set=f] .pick').click();
await page.locator('.set[data-kind=x][data-set=f] .pick').click();
await page.locator('.set[data-kind=win][data-set=c] .pick').click();
assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ cat: 'f', x: 'f', win: 'c' }));
assert.match(await page.textContent('#summary'), /gatos F, cruces F, ganar C/);
assert.equal(await page.locator('.set.live[data-set=f][data-kind=cat] .chip:visible').count(), 1);
await page.reload();
await page.waitForSelector('.set');
assert.equal(await page.locator('.pick.on').count(), 3);
await page.goto(BASE + '/');
await page.mouse.click(200, 400);
await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
let files = await page.evaluate(() => window.__michisAudio.files);
assert.ok(files.includes('cat/f-1.mp3') && files.includes('x/f-1.mp3') && files.includes('win/c.mp3'), files.join());
assert.ok(!files.some((f) => /^cat\/e-|^x\/a-|^win\/a/.test(f)), 'only the chosen sets are fetched');
ok('game loads exactly the chosen sets after reload (cat F, x F, win C)');

// unknown ids are ignored, then reset
await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ cat: 'b', x: 'f' })));
await page.reload();
await page.mouse.click(200, 400);
await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length === window.__michisAudio.total, null, { timeout: 8000 });
files = await page.evaluate(() => window.__michisAudio.files);
assert.ok(files.includes('cat/e-1.mp3') && files.includes('x/f-1.mp3') && files.includes('win/a.mp3'));
ok('unknown id ignored (falls back to the default), known one kept');
await page.goto(BASE + '/sonidos.html');
await page.waitForSelector('.set');
await page.click('#reset');
assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), null);
assert.equal(await page.locator('.pick.on').count(), 0);
await page.goto(BASE + '/');
await page.mouse.click(200, 400);
await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length === window.__michisAudio.total, null, { timeout: 8000 });
files = await page.evaluate(() => window.__michisAudio.files);
assert.ok(files.includes('cat/e-1.mp3') && files.includes('x/a-1.mp3') && files.includes('win/a.mp3'));
ok('"Volver a los de siempre" restores the defaults');

assert.deepEqual(errors, [], 'console errors');
assert.deepEqual(bad, [], 'failed requests');
console.log('all good');
await browser.close();
