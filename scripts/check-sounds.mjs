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
assert.equal(game.files.length, 14, 'defaults: 2 ui + 2 streak + 4 cat + 5 x + 1 win');
assert.ok(game.files.includes('x/q-1.mp3') && !game.files.some((f) => /^x\/a-|ambient\//.test(f)), 'the default cross set is Q (ping-pong), and Épico never fetches the rain');
for (const f of game.files) assert.equal(sounds.get('sounds/' + f), 200, f);
ok(`game: ${game.files.length} default samples fetched (200) and decoded`);
assert.deepEqual(bad, []);

// ---- the audition page ----
sounds.clear();
await page.goto(BASE + '/sonidos.html');
await page.waitForSelector('.set');
const expected = await page.evaluate(async () => {
  const m = await import(V('/js/sound-sets.js'));
  const st = await import(V('/js/streak.js'));
  return [...new Set([st.STREAK_FILES, m.CAT_SETS.flatMap((s) => m.filesOf('cat', s)), m.X_SETS.flatMap((s) => m.filesOf('x', s)), m.WIN_SETS.flatMap((s) => m.filesOf('win', s))].flat())];
});
await page.mouse.click(200, 30);
await page.waitForFunction((fs) => fs.every((f) => window.__michisAudio.loaded[f] > 0), expected, { timeout: 15000 }); // every one: other files (the rain) also land in `loaded`
for (const f of expected) assert.equal(sounds.get('sounds/' + f), 200, f);
const loaded = await page.evaluate(() => window.__michisAudio.loaded);
for (const f of expected) assert.ok(loaded[f] > 0, 'decoded ' + f);
ok(`sonidos: ${expected.length} files of all sets (crosses a-r) return 200 and decode`);
assert.equal(await page.locator('.set').count(), 4 + 18 + 5 + 4 + 4);
assert.equal(await page.locator('.grid .set[data-kind=x]').count(), 18, 'every cross set (a-r) sits in the one grid');
assert.ok(['g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r'].every((l) => expected.includes(`x/${l}-1.mp3`) && expected.includes(`x/${l}-off.mp3`)), 'the new sets are in the list that was fetched');
assert.equal(await page.locator('.seg button[aria-pressed=true]').textContent(), 'Con melodía');
{
  // the grid is compact: two cards per row, all fully inside a 390 px phone
  const boxes = await page.locator('.grid .set').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: Math.round(r.top + scrollY) }; }));
  assert.ok(boxes.every((b) => b.l >= 0 && b.r <= 390), 'inside the phone width');
  assert.equal(new Set(boxes.map((b) => b.t)).size, 9, 'two cards per row: 9 rows for 18 sets');
}
assert.equal(await page.locator('.set.live').count(), 5, 'cat, cross, win, the music and the rain (Sin música / Sin fondo in Épico)');
assert.match(await page.textContent('#summary'), /gatos G, cruces Q, ganar A/);
assert.match(await page.textContent('#summary'), /ambiente Épico/, 'the summary says the ambient');
assert.equal(await page.locator('.set.live .pick:visible').count(), 0, 'no "try it" button on what the game already plays');

// buttons play
let before = await page.evaluate(() => window.__starts);
await page.locator('.set[data-kind=cat][data-set=f] .play').click();
await page.waitForFunction((b) => window.__starts > b, before);
ok('cat play button plays');
// the cat card steps through a level of 6 cats; the 6th press is the ace (chord, boom, meow stack) plus exactly one jingle
{
  await page.reload();
  await page.waitForSelector('.set');
  await page.mouse.click(200, 30);
  const catBtn = page.locator('.set[data-kind=cat][data-set=g] .play');
  await catBtn.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length >= 20, null, { timeout: 10000 });
  const rates = [];
  for (let press = 1; press <= 6; press++) {
    const from = await page.evaluate(() => window.__michisAudio.plays.length);
    await catBtn.click();
    await page.waitForTimeout(700);
    const got = await page.evaluate((f) => window.__michisAudio.plays.slice(f), from);
    const meows = got.filter((x) => /^cat\//.test(x.file));
    rates.push(meows[0].rate);
    const mallets = got.filter((x) => x.file === 'streak/mallet.mp3').length;
    const wins = got.filter((x) => /^win\//.test(x.file));
    if (press === 1) assert.equal(mallets, 0, 'the first cat has no mallet note');
    if (press >= 2 && press < 6) assert.ok(mallets >= 1, `cat ${press} has a mallet note`);
    if (press < 6) { assert.equal(wins.length, 0, 'no jingle before the ace'); assert.equal(meows.length, 1); }
    else {
      assert.equal(wins.length, 1, 'the ace plays exactly one jingle');
      assert.equal(meows.length, 3, 'last meow plus a stack of two');
      assert.ok(mallets >= 5, 'chord + note layers');
      const jingleAt = wins[0].at;
      assert.ok(meows.every((m) => m.at < jingleAt), 'no meow starts after the jingle does');
    }
  }
  for (let i = 1; i < rates.length; i++) assert.ok(rates[i] > rates[i - 1], 'meow rate rises: ' + rates.join());
  await page.reload();
  await page.waitForSelector('.set');
  ok(`audition: 6 presses climb (${rates.map((r) => r.toFixed(2)).join(' ')}), the 6th is the ace with one jingle`);
}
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
assert.equal(after - before, 8 + 2, 'one cross per tile, plus the two notes of the release on the last tile');
assert.equal(await page.locator('.set[data-kind=x][data-set=f] .t.on').count(), 8);
ok('dragging the strip plays once per tile (8), the last one adds the release dyad, and draws 8 X');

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
assert.ok(!files.some((f) => /^cat\/g-|^x\/q-|^win\/a|ambient\//.test(f)), 'only the chosen sets are fetched');
ok('game loads exactly the chosen sets after reload (cat F, x F, win C)');

// unknown ids are ignored, then reset
await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ cat: 'b', x: 'f' })));
await page.reload();
await page.mouse.click(200, 400);
await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length === window.__michisAudio.total, null, { timeout: 8000 });
files = await page.evaluate(() => window.__michisAudio.files);
assert.ok(files.includes('cat/g-1.mp3') && files.includes('x/f-1.mp3') && files.includes('win/a.mp3'));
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
assert.ok(files.includes('cat/g-1.mp3') && files.includes('x/q-1.mp3') && files.includes('win/a.mp3'));
ok('"Volver a los de siempre" restores the defaults (cat G, cross Q, win A)');

// ---- a real level: the streak ----
async function openLevel(num = 1, keepSounds = false) {
  await page.goto(BASE + '/');
  await page.evaluate(([num, keep]) => { if (!keep) localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: num, best: {} } })); }, [num, keepSounds]);
  await page.reload();
  await page.evaluate((num) => { location.hash = '#/play/' + num; }, num);
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
  await page.waitForTimeout(400);
  return page.evaluate(async (num) => { const l = await (await import(V('/js/levels.js'))).levelByNumber(num); return { n: l.n, solution: l.solution }; }, num);
}
async function place(i) {
  const c = await page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(40);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(350);
}
const plays = () => page.evaluate(() => window.__michisAudio.plays.slice());
{
  const { n, solution } = await openLevel();
  const marks = [];
  for (let r = 0; r < n; r++) { marks.push((await plays()).length); await place(r * n + solution[r]); }
  await page.waitForTimeout(500);
  const all = await plays();
  const meows = [];
  for (let r = 0; r < n; r++) {
    const seg = all.slice(marks[r], r + 1 < n ? marks[r + 1] : undefined);
    const m = seg.find((x) => /^cat\//.test(x.file));
    assert.ok(m, `cat ${r + 1} meowed`);
    meows.push(m.rate);
    const mallets = seg.filter((x) => x.file === 'streak/mallet.mp3').length;
    assert.equal(mallets > 0, r > 0, `cat ${r + 1} mallet layer`);
    assert.ok(r === n - 1 || !seg.some((x) => /^win\//.test(x.file)), 'no jingle before the board is solved');
  }
  for (let i = 1; i < n; i++) assert.ok(meows[i] > meows[i - 1], 'real level: meow rate strictly rises ' + meows.join());
  const tail = all.slice(marks[n - 1]);
  const wins = tail.filter((x) => /^win\//.test(x.file));
  assert.equal(wins.length, 1, 'solving plays exactly one jingle');
  assert.ok(tail.filter((x) => /^cat\//.test(x.file)).every((x) => x.at < wins[0].at), 'no meow starts after the jingle');
  assert.ok(tail.filter((x) => x.file === 'streak/boom.mp3').length >= 2, 'the ace adds a full boom');
  ok(`real level (n=${n}): meow rates ${meows.map((r) => r.toFixed(2)).join(' ')}, then the ace with one jingle`);
}
{
  const { n, solution } = await openLevel();
  // a full board with the last cat breaking a rule: same column as the first one
  await page.evaluate(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); });
  for (let r = 0; r < n - 1; r++) await place(r * n + solution[r]);
  const lastRow = n - 1;
  const bad = lastRow * n + solution[0];
  const before = (await plays()).length;
  const vibBefore = await page.evaluate(() => window.__vib.length);
  await place(bad);
  const seg = (await plays()).slice(before);
  assert.ok(!seg.some((x) => /^win\//.test(x.file)), 'a full-but-wrong board has no jingle');
  assert.ok(!seg.some((x) => x.file === 'streak/boom.mp3'), 'and no boom');
  assert.equal(seg.filter((x) => /^cat\//.test(x.file)).length, 1, 'just one plain meow');
  assert.ok(Math.abs(seg.find((x) => /^cat\//.test(x.file)).rate - 2 ** (-6 / 12)) < 0.01, 'a plain low meow (p = 0)');
  const oh = seg.filter((x) => x.file === 'streak/mallet.mp3');
  assert.equal(oh.length, 4, 'the two-note oh-oh, once (each note with its soft octave)');
  const low = oh.filter((x) => x.rate < 1);
  assert.ok(low.length === 2 && Math.abs(low[0].rate - 2 ** (-5 / 12)) < 0.01 && Math.abs(low[1].rate - 2 ** (-9 / 12)) < 0.01, 'two mallet notes going down');
  assert.ok(low[1].at - low[0].at > 0.09 && low[1].at - low[0].at < 0.13, 'about 110 ms apart');
  assert.ok(oh.filter((x) => x.rate > 1).every((x) => x.gain < Math.max(...low.map((l) => l.gain))), 'the octave is softer');
  assert.ok(!seg.some((x) => x.file === 'violate.mp3'), 'it replaces the boop');
  const vibs = await page.evaluate(() => window.__vib.slice());
  assert.deepEqual(vibs.slice(vibBefore).filter((p) => Array.isArray(p)), [[25, 50, 25]], 'vibrates [25, 50, 25]');
  const marked = await page.evaluate(() => [...document.querySelectorAll('.cell')].map((c, i) => c.querySelector('.clash') ? i : -1).filter((i) => i >= 0));
  const expected = [];
  for (let r = 0; r < n; r++) expected.push(r * n + solution[0]);
  assert.ok(expected.every((i) => marked.includes(i)), 'the cells of the shared column flash');
  assert.ok(await page.evaluate((bad) => document.querySelectorAll('.cell')[bad].classList.contains('hx'), bad), 'the persistent outline stays');
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.clash').length), 0, 'the flash is gone after ~600 ms');
  // removing the wrong cat clears everything at once
  await place(bad);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hx, .cat.bad, .clash').length), 0, 'removing it clears every mark');
  ok('full-but-wrong board: plain low meow, no ace, no layers');
}

// ---- crosses: a phrase that hangs, a release, no fatigue ----
const cellXY = (i) => page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);

// ---- crosses with and without the melody: the switch on the page, saved with the pick, honoured by the game ----
{
  const dragStrip = async (set) => {
    const strip = page.locator(`.set[data-kind=x][data-set=${set}] .strip`);
    await strip.scrollIntoViewIfNeeded();
    const r = await strip.boundingBox();
    const from = await page.evaluate(() => window.__michisAudio.plays.length);
    await page.mouse.move(r.x + 2, r.y + r.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    for (let step = 0; step <= 60; step++) await page.mouse.move(r.x + 2 + (r.width - 4) * (step / 60), r.y + r.height / 2);
    await page.mouse.up();
    return (await page.evaluate((f) => window.__michisAudio.plays.slice(f), from)).filter((x) => x.file === `x/${set}-1.mp3`);
  };
  const spread = (xs) => Math.max(...xs.map((x) => x.rate)) / Math.min(...xs.map((x) => x.rate));
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length >= 100, null, { timeout: 10000 });
  let xs = await dragStrip('k');
  assert.equal(xs.length, 8);
  assert.ok(spread(xs) > 1.2, 'with the melody the strip climbs and falls: spread ' + spread(xs).toFixed(3));
  await page.locator('.seg button[data-melody="0"]').click();
  assert.equal(await page.locator('.seg button[aria-pressed=true]').textContent(), 'Sin melodía');
  assert.match(await page.textContent('#summary'), /cruces Q sin melodía/, 'the summary tells it');
  xs = await dragStrip('k');
  assert.equal(xs.length, 8);
  assert.ok(spread(xs) < 1.06, 'without it all 8 are the same note, give or take a hair: spread ' + spread(xs).toFixed(3));
  assert.ok(new Set(xs.map((x) => x.rate.toFixed(4))).size > 4, 'but with a tiny random variation');
  const stall = xs.findIndex((x, i) => i > 0 && x.at - xs[i - 1].at > 0.17); // a slow machine can stall mid-drag; judge the unbroken run
  const run = stall < 0 ? xs : xs.slice(0, stall);
  assert.ok(run.every((x, i) => i === 0 || x.gain <= run[i - 1].gain * 1.03), 'never louder than the one before');
  if (run.length === 8) assert.ok(xs[7].gain < xs[0].gain * 0.6, 'still quieter in a fast run');
  const rel = await page.evaluate(() => window.__michisAudio.plays.filter((x) => x.file === 'streak/mallet.mp3').length);
  assert.ok(rel >= 4, 'the release on the last tile is still there (two strips, two notes each)');
  xs = await dragStrip('b');
  assert.ok(spread(xs) < 1.06, 'the switch applies to every card, not just one');
  // nothing is saved until "Probar en el juego"
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), null);
  assert.equal(await page.locator('.set.live[data-kind=x]').count(), 0, 'no cross set is "in the game" while the switch differs from it');
  await page.locator('.set[data-kind=x][data-set=k] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ x: 'k', xMelody: false }));
  assert.match(await page.textContent('#summary'), /cruces K sin melodía/);
  await page.reload();
  await page.waitForSelector('.set');
  assert.equal(await page.locator('.seg button[aria-pressed=true]').textContent(), 'Sin melodía', 'the saved choice comes back with the page');
  assert.equal(await page.locator('.set.live[data-kind=x][data-set=k]').count(), 1);
  await page.locator('.seg button[data-melody="1"]').click();
  assert.equal(await page.locator('.set.live[data-kind=x]').count(), 0, 'with the switch back on, K is no longer what the game plays');
  assert.equal(await page.locator('.set[data-kind=x][data-set=k] .pick:visible').count(), 1);
  ok('crosses switch: with melody the strip climbs, without it all 8 are one note (varied a hair), still quieter in runs, release kept; saved as {x:"k",xMelody:false}');
  // the game after a reload
  await page.goto(BASE + '/');
  await page.waitForSelector('button');
  const num = await page.evaluate(async () => { const m = await import(V('/js/levels.js')); for (let i = 1; i < 400; i++) if ((await m.levelByNumber(i)).n === 9) return i; });
  const { n } = await openLevel(num, true);
  assert.equal(n, 9);
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ x: 'k', xMelody: false }));
  const from = (await plays()).length;
  const a = await cellXY(0); const b = await cellXY(7);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let step = 1; step <= 30; step++) await page.mouse.move(a.x + (b.x - a.x) * (step / 30), a.y);
  await page.mouse.up();
  await page.waitForTimeout(300);
  xs = (await plays()).slice(from).filter((x) => x.file === 'x/k-1.mp3');
  assert.equal(xs.length, 8, 'the game plays the chosen cross set');
  assert.ok(spread(xs) < 1.06, 'and honours "sin melodía": spread ' + spread(xs).toFixed(3));
  ok('game after reload: cross set K, eight crosses, one note (spread ' + spread(xs).toFixed(3) + ')');
  // and back to the default: with the melody the game climbs again
  await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ x: 'k' })));
  await openLevel(num, true);
  const from2 = (await plays()).length;
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let step = 1; step <= 30; step++) await page.mouse.move(a.x + (b.x - a.x) * (step / 30), a.y);
  await page.mouse.up();
  await page.waitForTimeout(300);
  xs = (await plays()).slice(from2).filter((x) => x.file === 'x/k-1.mp3');
  assert.ok(xs.length === 8 && spread(xs) > 1.2, 'without xMelody saved the game plays the phrase: spread ' + spread(xs).toFixed(3));
  ok('game with melody (default): spread ' + spread(xs).toFixed(3));
}

const releasesIn = (list) => list.filter((x) => x.file === 'streak/mallet.mp3').length / 2;
{
  // a drag of 8 crosses on a 9x9 level
  const num = await page.evaluate(async () => { const m = await import(V('/js/levels.js')); for (let i = 1; i < 400; i++) if ((await m.levelByNumber(i)).n === 9) return i; });
  const { n } = await openLevel(num);
  assert.equal(n, 9);
  const from = (await plays()).length;
  const a = await cellXY(0); const b = await cellXY(7);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let step = 1; step <= 30; step++) await page.mouse.move(a.x + (b.x - a.x) * (step / 30), a.y);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const xs = (await plays()).slice(from).filter((x) => x.file === 'x/q-1.mp3');
  assert.equal(xs.length, 8, 'eight crosses, eight plays of the first take');
  const semis = xs.map((x) => 12 * Math.log2(x.rate / xs[0].rate));
  assert.ok(semis.every((v) => v > -0.3 && v < 6), 'within +6 semitones of the first cross: ' + semis.map((v) => v.toFixed(1)));
  // a slow machine can stall mid-drag; past 180 ms the game rightly lets the level come back, so only judge the unbroken run
  const stall = xs.findIndex((x, i) => i > 0 && x.at - xs[i - 1].at > 0.17);
  const run = stall < 0 ? xs : xs.slice(0, stall);
  if (run.length === 8) assert.ok(xs[7].gain < xs[0].gain * 0.55 && xs[7].gain > xs[0].gain * 0.3, `quieter in a fast run: ${xs.map((x) => x.gain.toFixed(2))}`);
  assert.ok(run.every((x, i) => i === 0 || x.gain <= run[i - 1].gain * 1.03), 'never louder than the one before');
  ok(`drag of 8 crosses: pitch ${semis.map((v) => v.toFixed(1)).join(' ')} semitones, gain ${xs.map((x) => x.gain.toFixed(2)).join(' ')}`);
}
{
  const { n, solution } = await openLevel(1);
  // pick a row where only its last cross completes any line, so the count is unambiguous
  const row = await page.evaluate(async ({ n, solution }) => {
    const c = await import(V('/js/crosses.js')); const m = await import(V('/js/levels.js')); const lv = await m.levelByNumber(1);
    const reg = Uint8Array.from(lv.regions, (ch) => ch.charCodeAt(0) - 97);
    for (let r = 0; r < n; r++) {
      const cells = Array.from({ length: n }, (_, k) => r * n + k).filter((i) => i !== r * n + solution[r]);
      const marks = new Uint8Array(n * n); const seen = new Set(); let events = 0;
      for (const i of cells) { marks[i] = 1; const fresh = c.completedBy(n, reg, marks, i).filter((k) => !seen.has(k)); fresh.forEach((k) => seen.add(k)); if (fresh.length) events++; }
      if (events === 1 && seen.has('r' + r)) return { r, cells };
    }
    return null;
  }, { n, solution });
  assert.ok(row, 'a row that releases only at its last cross exists in level 1');
  // watch the sheen films (`.sh`, one per cell of a completed line) come and go: opacity only, and they remove themselves
  await page.evaluate(() => {
    window.__sh = [];
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.classList && n.classList.contains('sh')) window.__sh.push(n.getAnimations().flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !['offset', 'easing', 'composite', 'computedOffset'].includes(p)))));
    }))).observe(document.body, { subtree: true, childList: true });
  });
  const from = (await plays()).length;
  for (const i of row.cells) { const c = await cellXY(i); await page.mouse.click(c.x, c.y); await page.waitForTimeout(480); }
  await page.waitForTimeout(200);
  let seg = (await plays()).slice(from);
  assert.equal(releasesIn(seg), 1, 'completing the row triggers exactly one release');
  assert.equal(seg.filter((x) => x.file === 'x/q-1.mp3').length, row.cells.length, 'every cross still plays');
  // toggling the last cross (off, on) must not release again
  const last = await cellXY(row.cells.at(-1));
  for (let t = 0; t < 2; t++) { await page.mouse.click(last.x, last.y); await page.waitForTimeout(480); }
  await page.waitForTimeout(200);
  seg = (await plays()).slice(from);
  assert.equal(releasesIn(seg), 1, 'toggling the same cross does not farm the release');
  // the cat that closes the line has its own show: no release
  const open = await cellXY(row.r * n + solution[row.r]);
  await page.mouse.click(open.x, open.y); await page.waitForTimeout(40); await page.mouse.click(open.x, open.y);
  await page.waitForTimeout(500);
  assert.equal(releasesIn((await plays()).slice(from)), 1, 'placing the cat triggers no release');
  ok('a row completed by a cross releases once; toggling the cross and placing the cat do not release again');
}
// the sheen is a short film per cell that animates opacity only and removes itself
{
  await page.waitForTimeout(800);
  const films = await page.evaluate(() => ({ props: window.__sh, left: document.querySelectorAll('.sh').length }));
  assert.ok(films.props.length >= 5, `a completed line shows its sheen (${films.props.length} films)`);
  assert.ok(films.props.every((p) => p.length && p.every((x) => x === 'opacity')), `the sheen animates opacity only (${[...new Set(films.props.flat())]})`);
  assert.equal(films.left, 0, 'the sheen films remove themselves');
  ok('sheen: one opacity-only film per cell of the line, gone when done');
}

// ---- the ambients (T31): Épico is what it was, Relax is calm and has a rain ----
const semi = (r) => 12 * Math.log2(r);
let relaxBurst = 0;
const hasFile = (files, re) => files.some((f) => re.test(f));
/** Opens level `num` with the given settings / saved sounds, after the first touch, with everything for that ambient decoded. */
async function openAmbient(num, { settings = {}, sounds = null } = {}) {
  await page.goto(BASE + '/');
  await page.evaluate(([num, st, sounds]) => {
    localStorage.clear();
    localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: num, best: {} }, settings: st }));
    if (sounds) localStorage.setItem('michis.sounds', JSON.stringify(sounds));
  }, [num, settings, sounds]);
  await page.reload();
  await page.evaluate((num) => { location.hash = '#/play/' + num; }, num);
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
  await page.waitForTimeout(400);
  return page.evaluate(async (num) => { const l = await (await import(V('/js/levels.js'))).levelByNumber(num); return { n: l.n, solution: l.solution }; }, num);
}
const rainState = () => page.evaluate(() => window.__michisAudio.rain);
const audioFiles = () => page.evaluate(() => window.__michisAudio.files);
{
  // Épico opens a level without any rain
  await openAmbient(1);
  const r = await rainState();
  assert.equal(r.playing, false);
  assert.deepEqual(r.log, [], 'no rain event in Épico');
  assert.equal((await page.evaluate(() => window.__michisAudio.music)).playing, false, 'no music in Épico');
  assert.equal(hasFile(await audioFiles(), /ambient\//), false, 'Épico does not even fetch the rain or the music');
  ok('Épico: no rain (not fetched, not played)');
}
{
  // Relax: the sets, the rain at level open (fading in over 2 s), looping
  const { n, solution } = await openAmbient(1, { settings: { ambient: 'relax' } });
  const files = await audioFiles();
  assert.equal(files.length, 16, 'relax: 2 ui + 2 streak + 4 cat + 5 x + 1 win + the rain + the music');
  assert.ok(files.includes('x/i-1.mp3') && files.includes('win/c.mp3') && files.includes('ambient/rain-a.mp3') && files.includes('ambient/music-a.mp3') && !files.includes('ambient/rain-b.mp3') && !files.includes('ambient/music-b.mp3') && files.includes('cat/g-1.mp3'), files.join());
  assert.ok(!hasFile(files, /^x\/q-|^win\/a/), 'none of the epic defaults');
  assert.equal(sounds.get('sounds/ambient/rain-a.mp3'), 200);
  await page.waitForFunction(() => window.__michisAudio.rain.playing, null, { timeout: 5000 });
  const t0 = Date.now();
  const r = await rainState();
  assert.equal(r.loop, true, 'one looping source');
  assert.ok(Math.abs((r.loopEnd - r.loopStart) - 30) < 1e-6, 'the loop is 30 s');
  assert.ok(Math.abs(r.duration - 30.3) < 0.15, 'the file is 30 s + a 0.15 s pad on each side: ' + r.duration);
  assert.deepEqual(r.log.map((e) => e.what), ['start']);
  assert.equal(r.log[0].fade, 2, 'fades in over 2 s');
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 5000 });
  const m = await page.evaluate(() => window.__michisAudio.music);
  assert.equal(m.file, 'ambient/music-a.mp3', 'the melody plays together with the rain');
  assert.equal(m.loop, true);
  assert.ok(Math.abs(m.loopStart - 0.15) < 1e-6 && Math.abs(m.loopEnd - 60.15) < 1e-6, `music loops [0.15, 60.15]: ${m.loopStart}-${m.loopEnd}`);
  assert.ok(Math.abs(m.duration - 60.3) < 0.15, 'the music file is 60 s + a pad on each side: ' + m.duration);
  assert.equal(r.file, 'ambient/rain-a.mp3');
  assert.ok(r.gain < 0.9, 'still fading in right after the level opened: gain ' + r.gain);
  await page.waitForTimeout(Math.max(0, 2300 - (Date.now() - t0)));
  assert.ok((await rainState()).gain > 0.97, 'at full (quiet) level after 2 s: ' + (await rainState()).gain);
  ok(`Relax: ${files.length} files, the rain (${r.duration.toFixed(2)} s, loop ${r.loopStart}-${r.loopEnd}) starts at level open and fades in over 2 s`);

  // the cats: no climb, no layers, no boom, no ace stack; crosses lower and softer
  await page.evaluate(() => {
    window.__film = 0; window.__soft = 0;
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('film')) window.__film++; }))).observe(document.body, { subtree: true, childList: true });
    new MutationObserver((ms) => ms.forEach((m) => { if (m.target.classList && m.target.classList.contains('soft') && m.target.classList.contains('hop')) window.__soft++; })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  const x0 = await cellXY(0);
  const from = (await plays()).length;
  await page.mouse.click(x0.x, x0.y);
  await page.waitForTimeout(400);
  const xp = (await plays()).slice(from).filter((x) => x.file === 'x/i-1.mp3');
  assert.equal(xp.length, 1, 'a cross plays the gota');
  assert.ok(Math.abs(semi(xp[0].rate) + 3) < 0.25, 'the phrase is a minor third lower: ' + semi(xp[0].rate).toFixed(2));
  assert.ok(xp[0].gain < 0.83 && xp[0].gain > 0.7, 'and softer: ' + xp[0].gain.toFixed(2));
  await page.mouse.click(x0.x, x0.y); await page.waitForTimeout(500); // back to empty
  const marks = [];
  for (let r = 0; r < n; r++) { marks.push((await plays()).length); await place(r * n + solution[r]); }
  await page.waitForTimeout(600);
  const all = await plays();
  const rates = [];
  for (let r = 0; r < n; r++) {
    const seg = all.slice(marks[r], r + 1 < n ? marks[r + 1] : undefined);
    const meows = seg.filter((x) => /^cat\//.test(x.file));
    assert.equal(meows.length, 1, `cat ${r + 1}: exactly one meow (no stack)`);
    assert.ok(Math.abs(semi(meows[0].rate)) <= 2.1, `cat ${r + 1} stays within +/-2 semitones: ${semi(meows[0].rate).toFixed(2)}`);
    rates.push(meows[0].rate);
    assert.equal(seg.filter((x) => x.file === 'streak/mallet.mp3' || x.file === 'streak/boom.mp3').length, 0, `cat ${r + 1}: no layers, no boom, no chord`);
  }
  if (n >= 4) assert.ok(!rates.every((v, i) => i === 0 || v > rates[i - 1]), 'the meows do not climb');
  const tail = all.slice(marks[n - 1]);
  assert.equal(tail.filter((x) => /^win\//.test(x.file)).length, 1, 'one jingle');
  assert.equal(tail.filter((x) => x.file === 'win/c.mp3').length, 1, 'the music box, not the marimba');
  assert.equal(tail.filter((x) => /^cat\//.test(x.file)).length, 1, 'no meow stack at the ace');
  await page.waitForTimeout(700);
  const hopsSoft = await page.evaluate(() => ({ film: window.__film, soft: window.__soft, burst: window.__michisFx.lastBurst }));
  assert.equal(hopsSoft.film, 0, 'no flash film on the win');
  assert.ok(hopsSoft.soft >= n, 'every cat hops, gently: ' + hopsSoft.soft);
  const rr = await rainState();
  assert.equal(rr.playing, false, 'the rain stops on the win');
  assert.equal(rr.log.at(-1).what, 'stop');
  assert.equal(rr.log.at(-1).fade, 1.2);
  relaxBurst = hopsSoft.burst;
  ok(`Relax level (n=${n}): meow rates ${rates.map((v) => v.toFixed(2)).join(' ')}, no layers/boom/stack, music box, no flash, soft hops, burst ${hopsSoft.burst}, rain stopped on the win`);
}
{
  // the Épico win for comparison: the burst is about three times bigger, and the film is there
  const { n, solution } = await openAmbient(1);
  await page.evaluate(() => { window.__film = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('film')) window.__film++; }))).observe(document.body, { subtree: true, childList: true }); });
  for (let r = 0; r < n; r++) await place(r * n + solution[r]);
  await page.waitForTimeout(1300);
  const e = await page.evaluate(() => ({ film: window.__film, burst: window.__michisFx.lastBurst }));
  assert.ok(e.film >= 1, 'Épico keeps its flash film');
  assert.ok(relaxBurst <= e.burst * 0.4, `Relax burst ${relaxBurst} is about a third of Épico's ${e.burst}`);
  ok(`Épico win: flash film kept, burst ${e.burst} vs Relax ${relaxBurst}`);
}
{
  // the rain stops on leaving the level, when the page is hidden (and returns when it is shown), and never plays with the sound off
  await openAmbient(1, { settings: { ambient: 'relax' } });
  await page.waitForFunction(() => window.__michisAudio.rain.playing, null, { timeout: 5000 });
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  let r = await rainState();
  assert.equal(r.playing, false, 'hidden: the rain fades out');
  assert.equal(r.log.at(-1).fade, 0.5);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  r = await rainState();
  assert.equal(r.playing, true, 'shown again: the rain comes back while the level is open');
  await page.click('button[aria-label=Volver]');
  await page.waitForSelector('.home');
  r = await rainState();
  assert.equal(r.playing, false, 'leaving the level stops it');
  assert.equal(r.log.at(-1).what, 'stop');
  assert.equal(r.log.at(-1).fade, 0.4);
  ok('rain: fades out when hidden, comes back when shown, stops (0.4 s) when the level is left');
  await openAmbient(1, { settings: { ambient: 'relax', sound: false } });
  await page.waitForTimeout(600);
  r = await rainState();
  assert.equal(r.playing, false);
  assert.deepEqual(r.log, [], 'no rain with the sound off');
  ok('rain: not with the sound off');
}
{
  // the rain file: decodes, and its pad is the loop's own continuation (the end runs into the start)
  const r = await page.evaluate(async () => {
    const ab = await (await fetch(V('/sounds/ambient/rain-a.mp3'))).arrayBuffer();
    const buf = await new OfflineAudioContext(1, 44100, 44100).decodeAudioData(ab);
    const d = buf.getChannelData(0); const sr = buf.sampleRate;
    const a = Math.round(0.15 * sr); const b = a + 30 * sr; const w = Math.round(0.14 * sr);
    let ab_ = 0; let aa = 0; let bb = 0; let rmsAll = 0;
    for (let i = 0; i < w; i++) { ab_ += d[a + i] * d[b + i]; aa += d[a + i] ** 2; bb += d[b + i] ** 2; }
    for (let i = 0; i < d.length; i++) rmsAll += d[i] * d[i];
    let step = 0; for (let i = -50; i < 50; i++) step = Math.max(step, Math.abs(d[b + i] - d[b + i - 1]));
    let typ = 0; for (let i = a; i < a + 40000; i++) typ = Math.max(typ, Math.abs(d[i] - d[i - 1]));
    return { dur: buf.duration, ch: buf.numberOfChannels, corr: ab_ / Math.sqrt(aa * bb), rms: Math.sqrt(rmsAll / d.length), step, typ };
  });
  assert.equal(r.ch, 1);
  assert.ok(Math.abs(r.dur - 30.3) < 0.15, 'duration ' + r.dur);
  assert.ok(r.corr > 0.9, 'the end of the loop continues into its start: correlation ' + r.corr.toFixed(3));
  assert.ok(r.step < r.typ * 1.5, `no jump at the join: step ${r.step.toFixed(4)}, typical max ${r.typ.toFixed(4)}`);
  assert.ok(r.rms < 0.02, 'very quiet: rms ' + r.rms.toFixed(4));
  ok(`rain file: mono, ${r.dur.toFixed(2)} s, continuation correlation ${r.corr.toFixed(3)}, join step ${r.step.toFixed(4)} vs ${r.typ.toFixed(4)}, rms ${r.rms.toFixed(4)}`);
}
{
  // the melody (T33): independent of the rain; four cards, Escuchar toggles, one background preview at a time, the pick is what a Relax level plays
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ settings: { ambient: 'relax' } })); });
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  sounds.clear();
  assert.equal(await page.locator('.set[data-kind=music]').count(), 4, 'the Música section has 4 cards');
  assert.equal(await page.locator('.set[data-kind=music][data-set=n] .play').count(), 0, 'Sin música has no play button');
  assert.match(await page.textContent('#summary'), /música A/, 'the summary names the music');
  await page.mouse.click(200, 30);
  await page.waitForTimeout(1200);
  assert.ok(![...sounds.keys()].some((f) => /ambient\/music-[bc]/.test(f)), 'the other melodies are not fetched before Escuchar');
  const prev = () => page.evaluate(() => window.__michisAudio.music.preview);
  const btnB = page.locator('.set[data-kind=music][data-set=b] .play');
  await btnB.click();
  await page.waitForFunction(() => window.__michisAudio.music.preview, null, { timeout: 10000 });
  const pv = await prev();
  assert.equal(pv.file, 'ambient/music-b.mp3');
  assert.ok(pv.loop && Math.abs(pv.loopStart - 0.15) < 1e-6 && Math.abs(pv.loopEnd - 60.15) < 1e-6, 'the preview loops [0.15, 60.15]');
  assert.equal((await btnB.textContent()).trim(), 'Parar');
  assert.ok(!sounds.has('sounds/ambient/music-c.mp3'), 'C was not asked for');
  // a rain card takes over: one background preview at a time
  const btnRainA = page.locator('.set[data-kind=rain][data-set=a] .play');
  await btnRainA.click();
  await page.waitForFunction(() => window.__michisAudio.rain.preview && window.__michisAudio.rain.preview.file === 'ambient/rain-a.mp3', null, { timeout: 8000 });
  assert.equal((await btnB.textContent()).trim(), 'Escuchar', 'the melody card is back to Escuchar');
  assert.equal((await prev()).file, 'ambient/rain-a.mp3', 'the one preview is now the rain');
  await btnRainA.click();
  await page.waitForFunction(() => !window.__michisAudio.music.preview, null, { timeout: 3000 });
  ok('Música: 4 cards, Escuchar on B loops music-b [0.15, 60.15], a rain card replaces it, nothing else fetched before');
  await page.locator('.set[data-kind=music][data-set=c] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ music: 'c' }));
  assert.match(await page.textContent('#summary'), /música C/);
  const open1 = async () => {
    await page.goto(BASE + '/');
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress = { next: 1, best: {} }; localStorage.setItem('michis.v1', JSON.stringify(d)); });
    await page.reload();
    await page.evaluate(() => { location.hash = '#/play/1'; });
    await page.waitForSelector('.board');
    await page.mouse.click(200, 30);
  };
  await open1();
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 10000 });
  assert.equal((await page.evaluate(() => window.__michisAudio.music)).file, 'ambient/music-c.mp3', 'the level plays the chosen melody');
  assert.ok(!(await audioFiles()).includes('ambient/music-a.mp3'));
  await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ music: 'n' })));
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => window.__michisAudio.rain.playing, null, { timeout: 8000 });
  assert.equal((await page.evaluate(() => window.__michisAudio.music)).playing, false, 'Sin música: no music node, the rain still plays');
  assert.ok(!(await audioFiles()).some((f) => /^ambient\/music/.test(f)), 'Sin música: no music file');
  ok('Música: "Probar en el juego" on C makes a Relax level play music-c; "Sin música" plays nothing (the rain stays)');
}
{
  // the rain background (T32): four cards on /sonidos.html, Escuchar toggles a looping preview, the pick is what a Relax level plays
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ settings: { ambient: 'relax' } })); });
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  sounds.clear();
  assert.equal(await page.locator('.set[data-kind=rain]').count(), 4, 'the Fondo section has 4 cards');
  assert.equal(await page.locator('.set[data-kind=rain][data-set=n] .play').count(), 0, 'Sin fondo has no play button');
  assert.match(await page.textContent('#summary'), /fondo A/, 'the summary names the rain');
  await page.mouse.click(200, 30);
  await page.waitForTimeout(1200);
  assert.ok(![...sounds.keys()].some((f) => /ambient\/rain-[bc]/.test(f)), 'the other rain files are not fetched before Escuchar (A is the page\'s own Relax default)');
  const prev = () => page.evaluate(() => window.__michisAudio.rain.preview);
  const btnB = page.locator('.set[data-kind=rain][data-set=b] .play');
  await btnB.click();
  await page.waitForFunction(() => window.__michisAudio.rain.preview, null, { timeout: 8000 });
  let pv = await prev();
  assert.equal(pv.file, 'ambient/rain-b.mp3');
  assert.equal(pv.loop, true, 'the preview loops');
  assert.ok(Math.abs((pv.loopEnd - pv.loopStart) - 30) < 1e-6 && Math.abs(pv.duration - 30.3) < 0.15, 'a 30 s loop');
  assert.equal(sounds.get('sounds/ambient/rain-b.mp3'), 200);
  assert.ok(!sounds.has('sounds/ambient/rain-c.mp3'), 'C was not asked for, so not fetched');
  assert.equal((await btnB.textContent()).trim(), 'Parar');
  // another card takes over: one preview at a time
  await page.locator('.set[data-kind=rain][data-set=a] .play').click();
  await page.waitForFunction(() => window.__michisAudio.rain.preview && window.__michisAudio.rain.preview.file === 'ambient/rain-a.mp3', null, { timeout: 8000 });
  assert.equal((await btnB.textContent()).trim(), 'Escuchar', 'B is back to Escuchar');
  await page.locator('.set[data-kind=rain][data-set=a] .play').click();
  await page.waitForFunction(() => !window.__michisAudio.rain.preview, null, { timeout: 3000 });
  assert.equal((await page.locator('.set[data-kind=rain][data-set=a] .play').textContent()).trim(), 'Escuchar');
  assert.equal((await rainState()).playing, false, 'a preview is not the level\'s rain');
  ok('Fondo: 4 cards, Escuchar loops that file (B, 30 s loop), only one at a time, again stops it, nothing fetched before');
  // "Probar en el juego" on C, then a Relax level plays rain-c
  await page.locator('.set[data-kind=rain][data-set=c] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ rain: 'c' }));
  assert.match(await page.textContent('#summary'), /fondo C/);
  await page.goto(BASE + '/');
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress = { next: 1, best: {} }; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => window.__michisAudio.rain.playing, null, { timeout: 8000 });
  assert.equal((await rainState()).file, 'ambient/rain-c.mp3', 'the level plays the chosen rain');
  assert.ok((await audioFiles()).includes('ambient/rain-c.mp3') && !(await audioFiles()).includes('ambient/rain-a.mp3'));
  // "Sin fondo": no fetch, no node
  await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ rain: 'n' })));
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForTimeout(1500);
  assert.equal((await rainState()).playing, false, 'Sin fondo: no rain node');
  assert.ok(!(await audioFiles()).some((f) => /^ambient\/rain/.test(f)), 'Sin fondo: no rain file');
  ok('Fondo: "Probar en el juego" on C makes a Relax level play rain-c; "Sin fondo" fetches and plays nothing');
}
{
  // an explicit pick on /sonidos.html wins over the ambient's default for that kind; "Volver a los de siempre" gives the ambient's back
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ settings: { ambient: 'relax' } })); });
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  assert.match(await page.textContent('#summary'), /gatos G, cruces I, ganar C/, 'the page shows the relax defaults');
  assert.match(await page.textContent('#summary'), /ambiente Relax/);
  await page.mouse.click(200, 30);
  await page.locator('.set[data-kind=x][data-set=k] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ x: 'k' }));
  assert.match(await page.textContent('#summary'), /gatos G, cruces K, ganar C/);
  await page.goto(BASE + '/');
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress = { next: 1, best: {} }; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.reload();
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board');
  await page.mouse.click(200, 30);
  await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
  let files = await audioFiles();
  assert.ok(files.includes('x/k-1.mp3') && !files.includes('x/i-1.mp3'), 'the picked cross wins');
  assert.ok(files.includes('win/c.mp3') && files.includes('ambient/rain-a.mp3'), 'the rest stays the ambient\'s');
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  await page.click('#reset');
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), null);
  assert.match(await page.textContent('#summary'), /gatos G, cruces I, ganar C/, 'back to the ambient\'s defaults, not to Épico\'s');
  ok('a /sonidos.html pick wins over the ambient\'s default; "Volver a los de siempre" returns to Relax\'s own defaults');
}
{
  // Settings: the Ambiente switch, its line, the preview, and what it persists
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 1, best: {} } })); });
  await page.reload();
  await page.waitForSelector('.home');
  await page.click('.gear');
  const seg = page.locator('.sheet .seg[aria-label=Ambiente]');
  await seg.waitFor();
  assert.deepEqual(await seg.locator('button').allTextContents(), ['Épico', 'Relax']);
  assert.equal(await seg.locator('button.on').textContent(), 'Épico', 'Épico by default');
  assert.equal(await page.textContent('.sheet .ambient-note'), 'Cada gato más épico que el anterior');
  const from = (await plays()).length;
  await seg.locator('button[data-ambient=relax]').click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).settings.ambient), 'relax');
  assert.equal(await page.textContent('.sheet .ambient-note'), 'Música suave y lluvia de fondo');
  await page.waitForFunction(() => window.__michisAudio.rain.log.some((e) => e.what === 'start'), null, { timeout: 6000 });
  const pre = (await plays()).slice(from);
  assert.ok(pre.some((x) => x.file === 'x/i-1.mp3'), 'the preview plays one gota cross');
  assert.ok((await audioFiles()).includes('ambient/rain-a.mp3'), 'the rain is fetched when Relax is chosen');
  await page.waitForFunction(() => window.__michisAudio.rain.log.some((e) => e.what === 'stop'), null, { timeout: 6000 });
  assert.equal((await rainState()).playing, false, 'and fades out again after 2 s');
  ok('Settings: Ambiente switch (Épico / Relax), its line changes, Relax is saved, the preview is one gota and the rain in and out');
  const from2 = (await plays()).length;
  await seg.locator('button[data-ambient=epic]').click();
  assert.equal(await page.textContent('.sheet .ambient-note'), 'Cada gato más épico que el anterior');
  await page.waitForFunction((f) => window.__michisAudio.plays.slice(f).some((x) => /^cat\//.test(x.file)), from2, { timeout: 6000 });
  const top = (await plays()).slice(from2).find((x) => /^cat\//.test(x.file));
  assert.ok(Math.abs(semi(top.rate) - 7) < 0.2, 'Épico previews a meow at the top of the streak: ' + semi(top.rate).toFixed(2));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).settings.ambient), 'epic');
  assert.ok(!(await audioFiles()).some((f) => /^ambient\//.test(f)), 'back to Épico: the rain is not part of the game any more');
  ok('Settings: back to Épico previews a meow at the top of the streak (+7 semitones)');
}

assert.deepEqual(errors, [], 'console errors');
assert.deepEqual(bad, [], 'failed requests');
console.log('all good');
await browser.close();
