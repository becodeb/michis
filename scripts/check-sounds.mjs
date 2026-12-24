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
  window.__longStarts = []; // buffer durations of every started source (a music loop is minutes long)
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__starts++; if (this.buffer && this.buffer.duration > 20) window.__longStarts.push(this.buffer.duration); return orig.apply(this, a); };
});
const ok = (name) => console.log('ok  ', name);

// ---- the game ----
await page.goto(BASE + '/');
await page.waitForSelector('button');
await page.mouse.click(200, 400);
await page.waitForFunction(() => { const a = window.__michisAudio; return a && Object.keys(a.loaded).length === a.total; }, null, { timeout: 8000 });
const game = await page.evaluate(() => ({ files: window.__michisAudio.files, loaded: window.__michisAudio.loaded }));
assert.equal(game.files.length, 14, 'defaults: 2 ui + 2 streak + 4 cat + 5 x + 1 win');
assert.ok(game.files.includes('x/q-1.mp3') && !game.files.some((f) => /^x\/a-/.test(f)), 'the default cross set is Q (ping-pong)');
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
await page.waitForFunction((fs) => fs.every((f) => window.__michisAudio.loaded[f] > 0), expected, { timeout: 15000 });
for (const f of expected) assert.equal(sounds.get('sounds/' + f), 200, f);
const loaded = await page.evaluate(() => window.__michisAudio.loaded);
for (const f of expected) assert.ok(loaded[f] > 0, 'decoded ' + f);
ok(`sonidos: ${expected.length} files of all sets (crosses a-r) return 200 and decode`);
assert.equal(await page.locator('.set').count(), 4 + 18 + 6 + 7 + 15);
assert.equal(await page.locator('.grid .set[data-kind=x]').count(), 18, 'every cross set (a-r) sits in the one grid');
assert.ok(['g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r'].every((l) => expected.includes(`x/${l}-1.mp3`) && expected.includes(`x/${l}-off.mp3`)), 'the new sets are in the list that was fetched');
assert.equal(await page.locator('.seg button[aria-pressed=true]').textContent(), 'Con melodía');
{
  // the grid is compact: two cards per row, all fully inside a 390 px phone
  const boxes = await page.locator('.grid .set[data-kind=x]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: Math.round(r.top + scrollY) }; }));
  assert.ok(boxes.every((b) => b.l >= 0 && b.r <= 390), 'inside the phone width');
  assert.equal(new Set(boxes.map((b) => b.t)).size, 9, 'two cards per row: 9 rows for 18 sets');
}
assert.equal(await page.locator('.set.live').count(), 7, 'cat, cross, win and music, plus the vibrations C, A, A');
assert.match(await page.textContent('#summary'), /gatos G, cruces Q, ganar F/);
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
    const notes = got.filter((x) => x.file === 'streak/note.mp3').length;
    const wins = got.filter((x) => /^win\//.test(x.file));
    if (press === 1) assert.equal(notes, 0, 'the first cat has no note');
    if (press >= 2 && press < 6) assert.ok(notes >= 1, `cat ${press} has a note`);
    if (press < 6) { assert.equal(wins.length, 0, 'no jingle before the ace'); assert.equal(meows.length, 1); }
    else {
      assert.equal(wins.length, 1, 'the ace plays exactly one jingle');
      assert.equal(meows.length, 3, 'last meow plus a stack of two');
      assert.ok(notes >= 5, 'chord + note layers');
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
assert.ok(!files.some((f) => /^cat\/g-|^x\/q-|^win\/a/.test(f)), 'only the chosen sets are fetched');
ok('game loads exactly the chosen sets after reload (cat F, x F, win C)');

// unknown ids are ignored, then reset
await page.evaluate(() => localStorage.setItem('michis.sounds', JSON.stringify({ cat: 'b', x: 'f' })));
await page.reload();
await page.mouse.click(200, 400);
await page.waitForFunction(() => Object.keys(window.__michisAudio.loaded).length === window.__michisAudio.total, null, { timeout: 8000 });
files = await page.evaluate(() => window.__michisAudio.files);
assert.ok(files.includes('cat/g-1.mp3') && files.includes('x/f-1.mp3') && files.includes('win/f.mp3'));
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
assert.ok(files.includes('cat/g-1.mp3') && files.includes('x/q-1.mp3') && files.includes('win/f.mp3'));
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
    const notes = seg.filter((x) => x.file === 'streak/note.mp3').length;
    assert.equal(notes > 0, r > 0, `cat ${r + 1} note layer`);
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
  const oh = seg.filter((x) => x.file === 'streak/note.mp3');
  assert.equal(oh.length, 4, 'the two-note oh-oh, once (each note with its soft octave)');
  const low = oh.filter((x) => x.rate < 1);
  assert.ok(low.length === 2 && Math.abs(low[0].rate - 2 ** (-5 / 12)) < 0.01 && Math.abs(low[1].rate - 2 ** (-9 / 12)) < 0.01, 'two notes going down');
  assert.ok(low[1].at - low[0].at > 0.09 && low[1].at - low[0].at < 0.13, 'about 110 ms apart');
  assert.ok(oh.filter((x) => x.rate > 1).every((x) => x.gain < Math.max(...low.map((l) => l.gain))), 'the octave is softer');
  assert.ok(!seg.some((x) => x.file === 'violate.mp3'), 'it replaces the boop');
  const vibs = await page.evaluate(() => window.__vib.slice());
  assert.deepEqual(vibs.slice(vibBefore).filter((p) => Array.isArray(p)), [[45, 60, 45]], 'vibrates two firm knocks [45, 60, 45]');
  // the good cats before it: a double knock that firms up (taps, never a pulse over 40 ms)
  const good = vibs.slice(0, vibBefore).filter((p) => Array.isArray(p));
  assert.ok(good.length >= n - 1 && good.every((p) => p.filter((_, k) => k % 2 === 0).every((d) => d >= 12 && d <= 55)), 'good cats knock: ' + JSON.stringify(good));
  assert.deepEqual(good[0], [28, 40, 34], 'the first cat is a double knock');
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
  const rel = await page.evaluate(() => window.__michisAudio.plays.filter((x) => x.file === 'streak/note.mp3').length);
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

const releasesIn = (list) => list.filter((x) => x.file === 'streak/note.mp3').length / 2;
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

// ---- Épico is the only mode (T34): the old Relax ambient is gone ----
const hasFile = (files, re) => files.some((f) => re.test(f));
/** Opens level `num` with the given settings / saved sounds, after the first touch, with everything decoded. */
async function openWith(num, { settings = {}, sounds = null } = {}) {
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
const audioFiles = () => page.evaluate(() => window.__michisAudio.files);
{
  // the win keeps its flash film
  const { n, solution } = await openWith(1);
  await page.evaluate(() => { window.__film = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('film')) window.__film++; }))).observe(document.body, { subtree: true, childList: true }); });
  for (let r = 0; r < n; r++) await place(r * n + solution[r]);
  await page.waitForTimeout(1300);
  const e = await page.evaluate(() => ({ film: window.__film, burst: window.__michisFx.lastBurst }));
  assert.ok(e.film >= 1, 'the win keeps its flash film');
  assert.ok(e.burst >= 40, 'and the full burst: ' + e.burst);
  ok(`win: flash film kept, burst ${e.burst}`);
}
{
  // a device that saved ambient 'relax' once plays Épico: cat G, cross Q, nothing from ambient/
  await openWith(1, { settings: { ambient: 'relax' } });
  const files = await audioFiles();
  assert.equal(files.length, 14, '2 ui + 2 streak + 4 cat + 5 x + 1 win');
  assert.ok(files.includes('cat/g-1.mp3') && files.includes('x/q-1.mp3') && files.includes('win/f.mp3'), files.join());
  assert.equal(hasFile(files, /ambient\//), false, 'nothing under ambient/ is fetched');
  assert.ok(![...sounds.keys()].some((f) => /ambient\//.test(f)), 'and no such request was made');
  assert.equal(await page.evaluate(() => 'rain' in window.__michisAudio || window.__michisAudio.music.playing), false, 'no rain hook, no music');
  ok('a stored ambient "relax" is ignored: the level plays the Épico sets and fetches nothing under ambient/');
}
{
  // Settings has no Ambiente switch
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 1, best: {} }, settings: { ambient: 'relax' } })); });
  await page.reload();
  await page.waitForSelector('.home');
  await page.click('.gear');
  await page.waitForSelector('.sheet');
  assert.equal(await page.locator('.sheet .seg[aria-label=Ambiente], .sheet .ambient-note').count(), 0, 'no Ambiente switch');
  assert.ok(!(await page.textContent('.sheet')).includes('Ambiente'), 'the sheet never says Ambiente');
  ok('Settings: no Ambiente switch');
}
{
  // an explicit pick on /sonidos.html wins over the default; "Volver a los de siempre" gives the defaults back
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.sounds', JSON.stringify({ rain: 'c', x: 'k' })); });
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  assert.equal(await page.locator('.set').count(), 4 + 18 + 6 + 7 + 15, 'cat, cross, win, music and vibration sections');
  assert.equal(await page.locator('.set[data-kind=rain]').count(), 0, 'no Fondo section');
  assert.match(await page.textContent('#summary'), /gatos G, cruces K, ganar F/, 'old rain fields are ignored');
  assert.ok(!(await page.textContent('#summary')).includes('ambiente'), 'the summary has no ambient');
  await page.click('#reset');
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), null);
  assert.match(await page.textContent('#summary'), /gatos G, cruces Q, ganar F/);
  await page.locator('.set[data-kind=x][data-set=k] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ x: 'k' }));
  await openWith(1, { sounds: { x: 'k' } });
  const files = await audioFiles();
  assert.ok(files.includes('x/k-1.mp3') && !files.includes('x/q-1.mp3'), 'the picked cross wins');
  assert.ok(files.includes('win/f.mp3') && files.includes('cat/g-1.mp3'), 'the rest stays the default');
  ok('a /sonidos.html pick wins over the default; reset returns to cat G, cross Q, win A; no Fondo/Música sections');
}

{
  // the background music (T35): off by default, a toggle in Settings, one loop across screens, previews on /sonidos.html
  const music = () => page.evaluate(() => window.__michisAudio.music);
  const longStarts = () => page.evaluate(() => window.__longStarts.slice());
  const musicToggle = () => page.locator('.sheet label.toggle', { hasText: 'Música de fondo' }).locator('input');
  const openHome = async (settings) => {
    await page.goto(BASE + '/');
    await page.evaluate((st) => { const keep = localStorage.getItem('michis.sounds'); localStorage.clear(); if (keep) localStorage.setItem('michis.sounds', keep); localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 1, best: {} }, settings: st })); }, settings);
    await page.reload();
    await page.waitForSelector('.home');
  };
  // toggle off (the default): no music file is fetched, in a level either
  sounds.clear();
  await openWith(1);
  await page.waitForTimeout(800);
  assert.equal((await music()).playing, false);
  assert.ok(![...sounds.keys()].some((f) => /^sounds\/music\//.test(f)), 'no file under music/ with the toggle off');
  assert.equal(hasFile(await audioFiles(), /^music\//), false);
  ok('Música de fondo off: nothing under music/ is fetched');

  // on from Settings: it starts right away; off stops it
  await openHome({});
  await page.click('.gear');
  await page.waitForSelector('.sheet label.toggle');
  assert.equal(await musicToggle().isChecked(), false, 'off by default');
  await musicToggle().evaluate((el) => el.click());
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 15000 });
  let m = await music();
  assert.equal(m.file, 'music/g.mp3');
  assert.equal(m.loops, false, 'the pieces take turns');
  assert.equal(sounds.get('sounds/music/g.mp3'), 200);
  await musicToggle().evaluate((el) => el.click());
  await page.waitForFunction(() => !window.__michisAudio.music.playing, null, { timeout: 3000 });
  ok('Settings: the toggle starts music/g.mp3 and stops it');
  await musicToggle().evaluate((el) => el.click());
  for (const f of ['music/g.mp3', 'music/h.mp3', 'music/i.mp3', 'music/g.mp3']) {
    await page.waitForFunction((x) => window.__michisAudio.music.file === x, f, { timeout: 20000 });
    assert.deepEqual(await page.evaluate(() => Object.keys(window.__michisAudio.loaded).filter((x) => /^music\//.test(x))), [f], 'only the piece that plays stays decoded');
    await page.evaluate(() => window.__michisAudio.endMusic());
  }
  ok('when a piece ends the next one follows, round and round');
  await musicToggle().evaluate((el) => el.click());
  await page.waitForFunction(() => !window.__michisAudio.music.playing, null, { timeout: 3000 });

  // on, then a level: the same source keeps playing (not restarted)
  await musicToggle().evaluate((el) => el.click());
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 15000 });
  const before = (await longStarts()).length;
  await page.mouse.click(200, 60); await page.waitForTimeout(500);
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board');
  await page.waitForTimeout(800);
  assert.equal((await music()).playing, true, 'still playing in the level');
  assert.equal((await longStarts()).length, before, 'no new music source was started by the navigation');
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForSelector('.home');
  assert.equal((await longStarts()).length, before, 'nor when going back home');
  ok('the music keeps playing (same source) from home into a level and back');

  // Sonido off stops it
  await page.evaluate(async () => (await import(V('/js/storage.js'))).setSetting('sound', false));
  await page.waitForFunction(() => !window.__michisAudio.music.playing, null, { timeout: 3000 });
  ok('Sonido off stops the music');

  // after a reload with the toggle on it starts on the first touch
  await openHome({ music: true });
  assert.equal((await music()).playing, false, 'nothing before the first touch');
  await page.mouse.click(200, 400);
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 15000 });
  ok('with the toggle saved on, the music starts on the first touch');

  // /sonidos.html: Escuchar on C previews music/c.mp3, again stops it; the pick E plus the toggle plays music/e.mp3 in the game
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); });
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  sounds.clear();
  assert.equal(await page.locator('.set[data-kind=music]').count(), 7, 'seven music cards');
  assert.match(await page.textContent('#summary'), /música G/);
  await page.mouse.click(200, 30);
  await page.waitForTimeout(1500);
  assert.ok(![...sounds.keys()].some((f) => /music\//.test(f)), 'no music file is fetched before Escuchar');
  const btnC = page.locator('.set[data-kind=music][data-set=c] .play');
  await btnC.click();
  await page.waitForFunction(() => window.__michisAudio.music.preview, null, { timeout: 20000 });
  const pv = (await music()).preview;
  assert.equal(pv.file, 'music/c.mp3');
  assert.ok(pv.loop && Math.abs(pv.loopStart - 0.15) < 1e-6 && Math.abs(pv.loopEnd - 190.15) < 1e-6, 'loops [0.15, 190.15]');
  assert.equal((await btnC.textContent()).trim(), 'Parar');
  assert.equal((await music()).playing, false, 'a preview is not the game\'s music');
  await btnC.click();
  await page.waitForFunction(() => !window.__michisAudio.music.preview, null, { timeout: 3000 });
  assert.equal((await btnC.textContent()).trim(), 'Escuchar');
  ok('sonidos: Escuchar on C plays music/c.mp3 looping, a second press stops it, nothing fetched before');
  await page.locator('.set[data-kind=music][data-set=e] .pick').click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('michis.sounds')).music), 'e');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1') || '{}').settings?.music ?? false), false, 'choosing a set does not turn the music on');
  await openHome({ music: true });
  await page.mouse.click(200, 400);
  await page.waitForFunction(() => window.__michisAudio.music.playing, null, { timeout: 15000 });
  assert.equal((await music()).file, 'music/e.mp3');
  assert.equal((await music()).loops, true, 'a picked piece loops alone');
  ok('"Probar en el juego" on E plus the toggle plays music/e.mp3');
}
// ---- vibration choice (T38) ----
{
  await page.goto(BASE + '/sonidos.html');
  await page.waitForSelector('.set');
  await page.evaluate(() => { localStorage.removeItem('michis.sounds'); window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); (window.__vt ||= []).push(performance.now()); return true; } }); });
  await page.reload();
  await page.waitForSelector('.set');
  await page.evaluate(() => { window.__vib = []; window.__vt = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); window.__vt.push(performance.now()); return true; } }); });
  assert.equal(await page.locator('#vibracion .set').count(), 15, 'the Vibración section has 15 cards (5 cruz, 6 gato, 4 ganar)');
  assert.deepEqual([await page.locator('.set[data-kind=hcross]').count(), await page.locator('.set[data-kind=hcat]').count(), await page.locator('.set[data-kind=hwin]').count()], [5, 6, 4]);
  assert.equal(await page.locator('.set.live[data-kind^=h]').count(), 3, 'the current ones are in the game');
  assert.equal(await page.locator('#vibracion .novib').count(), 0, 'no "does not vibrate" note where it can');
  assert.match(await page.textContent('#summary'), /vibración C\/A\/A/);
  await page.locator('.set[data-kind=hcat][data-set=e] .play').first().click();
  assert.deepEqual(await page.evaluate(() => window.__vib), [[18, 26, 18, 26, 18]], 'Sentir on gato E vibrates the trill');
  await page.locator('.set[data-kind=hwin][data-set=d] .play').first().click();
  assert.deepEqual(await page.evaluate(() => window.__vib.at(-1)), [14, 60, 22, 60, 32, 60, 45]);
  // the streak: 5 cats 450 ms apart, firmer and with an extra knock at the end (gato A)
  await page.evaluate(() => { window.__vib = []; });
  await page.locator('.set[data-kind=hcat][data-set=a] .play').nth(1).click();
  await page.waitForTimeout(450 * 4 + 400);
  assert.deepEqual(await page.evaluate(() => window.__vib), [[28, 40, 34], [28, 40, 34], [33, 40, 39], [33, 40, 39, 30, 39], [33, 40, 39, 30, 39]], 'Sentir racha: p 0, .25, .5, .75, 1');
  // the drag strip ticks per tile with the game throttle: a fast drag is fewer than 8 taps, a slow one has 8
  await page.evaluate(() => { window.__vib = []; window.__vt = []; });
  const hs = page.locator('.set[data-kind=hcross][data-set=d] .strip');
  await hs.scrollIntoViewIfNeeded();
  const hb = await hs.boundingBox();
  await page.mouse.move(hb.x + 3, hb.y + hb.height / 2);
  await page.mouse.down();
  for (let step = 0; step <= 40; step++) await page.mouse.move(hb.x + 3 + (hb.width - 6) * (step / 40), hb.y + hb.height / 2);
  await page.mouse.up();
  const fast = await page.evaluate(() => window.__vib.slice());
  assert.ok(fast.length >= 1 && fast.every((v) => v === 24), 'the drag ticks 24 (cruz D): ' + JSON.stringify(fast));
  const gaps = await page.evaluate(() => window.__vt.slice(1).map((t, k) => t - window.__vt[k]));
  assert.ok(gaps.every((g) => g >= 50), 'the drag keeps the game throttle (55 ms): ' + JSON.stringify(gaps));
  assert.equal(await page.locator('.set[data-kind=hcross][data-set=d] .t.on').count(), 8, 'every tile lights up');
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__vib = []; });
  for (let i = 0; i < 8; i++) { await page.mouse.move(hb.x + 3 + (hb.width - 6) * ((i + 0.5) / 8), hb.y + hb.height / 2); if (i === 0) await page.mouse.down(); await page.waitForTimeout(70); }
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.__vib.slice()), Array(8).fill(24), 'a slow drag ticks once per tile');
  // choose cruz D and gato C for the game
  await page.locator('.set[data-kind=hcross][data-set=d] .pick').click();
  await page.locator('.set[data-kind=hcat][data-set=c] .pick').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('michis.sounds')), JSON.stringify({ hcross: 'd', hcat: 'c' }));
  assert.match(await page.textContent('#summary'), /vibración D\/C\/A/);
  assert.equal(await page.locator('.set.live[data-kind=hcross][data-set=d]').count(), 1);
  ok('sonidos: 15 vibration cards, Sentir, Sentir racha, the throttled drag strip, the choice and the summary');
  // in the game: a cross vibrates 24 and the first good cat [16, 32, 40]
  const { n, solution } = await openLevel(1, true);
  await page.evaluate(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); });
  const cell = await page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, solution[0] === 0 ? 1 : 0);
  await page.mouse.click(cell.x, cell.y);
  await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => window.__vib.slice()), [24], 'placing a cross vibrates 24 (cruz D)');
  await page.evaluate(() => { window.__vib = []; });
  await place(solution[0]);
  const first = await page.evaluate(() => window.__vib.filter((p) => Array.isArray(p)));
  assert.deepEqual(first[0], [16, 32, 40], 'the first good cat knocks as gato C');
  ok('game: cruz D vibrates 24 and the first cat with gato C vibrates [16, 32, 40]');
  await page.evaluate(() => localStorage.removeItem('michis.sounds'));
  // removing a mark: a tap of its own, [8, 20, 8]
  await openLevel(1);
  await page.evaluate(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); });
  const c0 = await page.evaluate((i) => { const r = document.querySelectorAll('.cell')[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, solution[0] === 0 ? 1 : 0);
  await page.mouse.click(c0.x, c0.y); await page.waitForTimeout(600);
  await page.evaluate(() => { window.__vib = []; });
  await page.mouse.click(c0.x, c0.y); await page.waitForTimeout(400);
  assert.deepEqual(await page.evaluate(() => window.__vib.slice()), [[8, 20, 8]], 'removing a mark vibrates [8, 20, 8]');
  ok('game: removing a mark vibrates [8, 20, 8]');
  // with Sonido off the vibration still plays (Vibración is the only switch)
  await page.goto(BASE + '/');
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 1, best: {} }, settings: { sound: false, haptics: true } })); });
  await page.reload();
  await page.waitForSelector('.home');
  await page.evaluate(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); });
  await page.locator('button:has-text("Amigos")').first().click();
  assert.deepEqual(await page.evaluate(() => window.__vib.slice(0, 1)), [12], 'pressing a home button vibrates 12, with Sonido off');
  await page.goto(BASE + '/');
  await page.evaluate(() => { location.hash = '#/play/1'; });
  await page.waitForSelector('.board .cell');
  await page.evaluate(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); });
  await place(solution[0]);
  assert.ok((await page.evaluate(() => window.__vib.filter((p) => Array.isArray(p)))).length >= 1, 'a cat still vibrates with Sonido off');
  ok('Sonido off, Vibración on: home buttons (12) and cats still vibrate');
}
assert.deepEqual(errors, [], 'console errors');
assert.deepEqual(bad, [], 'failed requests');
console.log('all good');
await browser.close();
