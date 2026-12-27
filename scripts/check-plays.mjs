// How levels are played, end to end (public/js/plays.js -> POST /api/plays -> DATA_DIR/plays.jsonl), in headless Chromium with the
// force flag on (without it nothing is recorded under automation, which is the last thing checked).
//   node scripts/check-plays.mjs                       starts its own server on PORT (3141) with a scratch DATA_DIR
//   BASE=http://localhost:3000 DATA_DIR=<the server's> node scripts/check-plays.mjs     uses a server that is already running
// Needs PLAYS_CACHE_MS=0 on a server that is already running if you also read the totals or the best times (section 6b); the other checks read the file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium, quietInstall, settled, cellCenter, tapCell, doubleTap } from './lib.mjs';

const PORT = Number(process.env.PORT || 3141);
const BASE = process.env.BASE || `http://localhost:${PORT}`;
const DATA = process.env.DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'michis-plays-'));
if (process.env.BASE && !process.env.DATA_DIR) throw new Error('with BASE, set DATA_DIR to the data directory of that server');
const FILE = path.join(DATA, 'plays.jsonl');

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = () => { try { return fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const runs = (f = () => true) => lines().filter((r) => r.kind !== 'history' && f(r));
const until = async (fn, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) { try { if (await fn()) return true; } catch { /* not yet */ } } return false; };

let child = null;
if (!process.env.BASE) {
  fs.mkdirSync(DATA, { recursive: true });
  child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, RATE_BURST: '100000', RATE_PER_MIN: '100000', PLAYS_CACHE_MS: '0' }, stdio: 'ignore' });
  process.on('exit', () => child && child.kill());
  if (!await until(async () => (await fetch(`${BASE}/health`)).ok, 8000)) throw new Error('server did not start');
}
const before = lines().length;

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const newContext = async (force) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript((force) => {
    if (force) localStorage.setItem('michis.perf.force', '1');
    // a player at level 5 who has played 1 to 4 before (and, as a trap, a time of level 231, which must never be sent), calm mode on
    if (!localStorage.getItem('michis.v1')) {
      const best = (ms) => ({ ms, hints: 0, errors: 0, crown: true });
      localStorage.setItem('michis.v1', JSON.stringify({
        progress: { next: 5, best: { 1: best(21000), 2: best(32000), 3: best(45000), 4: { ms: 61000, hints: 2, errors: 1, crown: false }, 231: best(99000) }, migrated: true },
        calm: { next: 1 }, settings: { calm: true }, install: { last: Date.now(), done: true },
      }));
    }
    window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`;
  }, force);
  const page = await ctx.newPage();
  await quietInstall(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, errors };
};

const { ctx, page, errors } = await newContext(true);
const open = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector('.board .cell'); await settled(page); await page.waitForTimeout(400); };
const home = async () => { await page.evaluate(() => { location.hash = '#/home'; }); await page.waitForSelector('.home'); await page.waitForTimeout(300); };
const board = (mode, num) => page.evaluate(async ([mode, num]) => {
  const m = await import(V('/js/levels.js'));
  const l = mode === 'calm' ? await m.calmLevel(num) : await m.levelByNumber(num);
  return { n: l.n, solution: l.solution, regions: l.regions, sig: m.boardSig(l) };
}, [mode, num]);
const cats = () => page.evaluate(() => [...document.querySelectorAll('.board .cell')].flatMap((c, i) => (c.querySelector('.cat:not(.leaving)') ? [i] : [])));
const queue = () => page.evaluate(() => JSON.parse(localStorage.getItem('michis.plays.queue') || '[]'));
const hide = (hidden) => page.evaluate((hidden) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
const sendWait = () => sleep(4800); // the record goes out 3.5 s after it ends
const mono = (moves) => moves.every((m, i) => i === 0 || m[0] >= moves[i - 1][0]);
const wrongCell = (b, row) => row * b.n + ((b.solution[row] + 1) % b.n);

try {
  // ---- 1. the app starts: the times the phone already has are sent once, levels 1 to 230 only ----
  await page.goto(`${BASE}/#/home`);
  await page.waitForSelector('.home');
  const iid = await page.evaluate(() => localStorage.getItem('michis.perf.id'));
  check('the history reaches the server', await until(() => lines().some((r) => r.kind === 'history')), `${lines().length - before} new lines`);
  const hist = lines().filter((r) => r.kind === 'history');
  check('history: levels 1 to 4 with their time, hints and errors, not 231', hist.length === 1 && JSON.stringify(hist[0].times) === JSON.stringify([[1, 21000, 0, 0], [2, 32000, 0, 0], [3, 45000, 0, 0], [4, 61000, 2, 1]]), JSON.stringify(hist[0]?.times));
  check('history carries the install id and the flag is set', hist[0]?.iid === iid && (await page.evaluate(() => localStorage.getItem('michis.plays.history'))) === '1');
  await page.reload(); await page.waitForSelector('.home'); await sleep(3500);
  check('history is sent once per install (a reload sends none)', lines().filter((r) => r.kind === 'history').length === 1);

  // ---- 2. a normal level: a cross, a double-tap cat, an undo, a hint, and the win ----
  const b5 = await board('campaign', 5);
  await open('#/play/5');
  const t0 = Date.now();
  const W = wrongCell(b5, 0);
  await tapCell(page, W); await page.waitForTimeout(600); // a single tap: a cross
  const A = 1 * b5.n + b5.solution[1];
  await doubleTap(page, A); await page.waitForTimeout(500); // a double tap: a cat
  await page.click('.tool.undo'); await page.waitForTimeout(400); // takes that cat away
  const B = 2 * b5.n + b5.solution[2];
  await doubleTap(page, B); await page.waitForTimeout(500);
  await page.click('.tool.hint'); await page.waitForTimeout(500); // asks for a hint
  await page.click('.tool.hint'); await page.waitForTimeout(600); // applies it
  for (let r = 0; r < b5.n; r++) {
    if ((await cats()).includes(r * b5.n + b5.solution[r])) continue;
    await doubleTap(page, r * b5.n + b5.solution[r]); await page.waitForTimeout(450);
  }
  await page.waitForSelector('.sheet .win', { timeout: 15000 });
  const wall = Date.now() - t0;
  const mid = await queue();
  check('the finished level is in the queue, before it is sent', mid.length === 1 || lines().some((r) => r.num === 5), `${mid.length} queued`);
  await sendWait();
  const r5 = runs((r) => r.mode === 'campaign' && r.num === 5);
  check('one record for the level, sent once', r5.length === 1, `${r5.length}`);
  const w = r5[0] || { moves: [] };
  console.log(`      example: ${JSON.stringify({ ...w, moves: w.moves.slice(0, 6) })}`);
  const nm = (what) => w.moves.filter((m) => m[2] === what);
  check('fields', w.v === 1 && /^[0-9a-f]{16}$/.test(w.id) && w.iid === iid && w.end === 'win' && w.n === b5.n && w.sig === b5.sig && w.resumed === false && w.marksAtStart === 0 && w.num === 5 && !('date' in w) && typeof w.at === 'number');
  check('time is the active time of the level', w.ms > 4000 && w.ms <= wall + 500, `ms ${w.ms}, wall ${wall}`);
  check('hints and errors', w.hints === 1 && w.errors === 0, `${w.hints} hints, ${w.errors} errors`);
  check('the first move is the cross', JSON.stringify(w.moves[0]?.slice(1, 4)) === JSON.stringify([W, 'x', 1]) && w.moves[0][0] > 200, JSON.stringify(w.moves[0]));
  check('a double tap is a single c, never an x then a c', nm('x').length === 1 && nm('c').some((m) => m[1] === A) && !w.moves.some((m, i) => m[2] === 'x' && w.moves[i + 1]?.[2] === 'c' && w.moves[i + 1][1] === m[1]));
  check('the cats count what is on the board', nm('c')[0][3] === 1 && nm('c').every((m) => m[3] >= 1 && m[3] <= b5.n), JSON.stringify(nm('c').map((m) => m[3])));
  check('undo, hint asked and hint applied are there, in that order', ['u', 'h', 'a'].every((k) => nm(k).length === 1) && nm('u')[0][0] < nm('h')[0][0] && nm('h')[0][0] < nm('a')[0][0] && nm('u')[0][1] === A);
  check('times never go backwards and stay within the level time', mono(w.moves) && w.moves.at(-1)[0] <= w.ms, `last ${w.moves.at(-1)?.[0]}, ms ${w.ms}`);
  check('the queue is empty once it was sent', (await queue()).length === 0);
  // the board travels with the record, and the server worked out what the player found: the cross, then the cat (taking it away and putting
  // another one is not a finding of the one taken away, and the hint is the player's to ask)
  const cs5 = nm('c');
  const f5 = w.why?.f || [];
  check('the record carries its board and the stored line has the findings: the cross first, with the wait up to it', w.regions === b5.regions && w.why?.v === 3 && f5.length >= 3 && f5.every((x) => x.length === 9 && typeof x[1] === 'string')
    && f5[0][0] === 'x' && f5[0][3] === w.moves[0][0] && f5[0][5] === 1 && f5[0][7] === 0 && f5[0][8] === 1, JSON.stringify(w.why));
  check('the cat after it is the next finding, from the cross to the cat', f5[1]?.[0] === 'c' && f5[1][3] === cs5[0][0] - w.moves[0][0] && f5[1][5] === 0 && f5[1][7] === 0 && f5[1][8] === 0, JSON.stringify(f5[1]));
  check('the hint of the run is in the record with the cells it changed', nm('a')[0].length === 5 && Array.isArray(nm('a')[0][4]) && nm('u')[0].length === 5 && nm('u')[0][4].includes(A * 4), JSON.stringify([nm('a')[0], nm('u')[0]]));
  await page.evaluate(() => document.querySelectorAll('.sheet-back').forEach((n) => n.remove()));

  // ---- 3. a level left half way: away time is not counted and a mere visibilitychange is the same record ----
  await home();
  const b6 = await board('campaign', 6);
  await open('#/play/6');
  await tapCell(page, wrongCell(b6, 0)); await page.waitForTimeout(600);
  await hide(true);
  await page.waitForTimeout(200);
  const snap = await queue();
  check('hiding the page keeps what there is as a leave', snap.length === 1 && snap[0].end === 'leave' && snap[0].moves.length === 1 && snap[0].sig === b6.sig, `${snap.length} queued`);
  await sleep(3000); // away for 3 s
  await hide(false);
  await page.waitForTimeout(150);
  await doubleTap(page, 2 * b6.n + b6.solution[2]); await page.waitForTimeout(400);
  await home();
  await sendWait();
  const r6 = runs((r) => r.mode === 'campaign' && r.num === 6);
  check('one record for the whole visit, the same one the snapshot was', r6.length === 1 && r6[0].id === snap[0]?.id && r6[0].end === 'leave' && r6[0].moves.length === 2, `${r6.length} records`);
  const gap = r6[0] ? r6[0].moves[1][0] - r6[0].moves[0][0] : -1;
  check('the 3 s away are not in the times', gap > 0 && gap < 1800 && r6[0].ms < 2800, `gap ${gap}, ms ${r6[0]?.ms}`);
  // coming back to it: the saved game is loaded
  await open('#/play/6');
  await tapCell(page, wrongCell(b6, 3)); await page.waitForTimeout(500);
  await home();
  await sendWait();
  const r6b = runs((r) => r.mode === 'campaign' && r.num === 6);
  check('a saved game that is played again is a new record, flagged resumed, with its marks', r6b.length === 2 && r6b[1].resumed === true && r6b[1].marksAtStart === 2 && r6b[1].id !== r6b[0].id, JSON.stringify(r6b[1] && { resumed: r6b[1].resumed, marks: r6b[1].marksAtStart }));

  // ---- 3b. a drag and the undo of it carry the cells they changed, and the finding comes out of the stored line ----
  await home();
  const b4 = await board('campaign', 4);
  await open('#/play/4');
  let run3 = null; // three empty cells in a row, none of them a cat of the solution
  for (let r = 0; r < b4.n && !run3; r++) for (let c0 = 0; c0 + 2 < b4.n && !run3; c0++) if ([0, 1, 2].every((k) => b4.solution[r] !== c0 + k)) run3 = [0, 1, 2].map((k) => r * b4.n + c0 + k);
  const drag = async (from, to) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); };
  await drag(await cellCenter(page, run3[0]), await cellCenter(page, run3[2]));
  await page.waitForTimeout(700);
  await page.click('.tool.undo'); await page.waitForTimeout(500);
  await tapCell(page, run3[0]); await page.waitForTimeout(500); // one cross on its own: no codes
  await home();
  await sendWait();
  const r4 = runs((r) => r.mode === 'campaign' && r.num === 4)[0] || { moves: [] };
  const dragMove = r4.moves.find((m) => m[2] === 'x' && m[3] === 3);
  const undoMove = r4.moves.find((m) => m[2] === 'u');
  const codes = (cells, mark) => JSON.stringify(cells.map((c) => c * 4 + mark).sort((x, y) => x - y));
  check('the drag stores every cell it crossed', !!dragMove && dragMove.length === 5 && JSON.stringify([...dragMove[4]].sort((x, y) => x - y)) === codes(run3, 1), JSON.stringify(dragMove));
  check('the undo of it stores the cells as they became (empty)', !!undoMove && undoMove.length === 5 && JSON.stringify([...undoMove[4]].sort((x, y) => x - y)) === codes(run3, 0), JSON.stringify(undoMove));
  const single = r4.moves.filter((m) => m[2] === 'x' && m[3] === 1);
  check('a single cross has no codes', single.length === 1 && single[0].length === 4, JSON.stringify(single));
  check('the stored line has the finding of the drag: crosses, three cells, the wait up to it', Array.isArray(r4.why?.f) && r4.why.v === 3 && r4.why.f[0]?.[0] === 'x' && r4.why.f[0][8] === 3 && r4.why.f[0][3] === dragMove?.[0], JSON.stringify(r4.why));

  // ---- 4. the daily, with and without a move ----
  await open('#/daily'); await home(); // no move: no record
  await open('#/daily');
  await tapCell(page, 0); await page.waitForTimeout(500);
  await home();
  await sendWait();
  const day = runs((r) => r.mode === 'daily');
  const today = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  check('a level with no move leaves no record; the daily has num 0, its date and its sig', day.length === 1 && day[0].num === 0 && day[0].date === today && /^d\d+:/.test(day[0].sig) && day[0].moves.length === 1, JSON.stringify(day.map((r) => [r.num, r.date, r.sig])));

  // ---- 5. calm mode: a miss, the last life, "Probar de nuevo" is a new record, then the win ----
  const c1 = await board('calm', 1);
  await open('#/calm/1');
  for (let r = 0; r < 3; r++) { await tapCell(page, wrongCell(c1, r)); await page.waitForTimeout(700); }
  await page.waitForSelector('.lost-sheet', { timeout: 6000 });
  await page.waitForTimeout(300);
  await page.locator('.sheet .btn', { hasText: 'Probar de nuevo' }).click();
  await page.waitForTimeout(600);
  for (let r = 0; r < c1.n; r++) { await tapCell(page, r * c1.n + c1.solution[r]); await page.waitForTimeout(650); }
  await page.waitForSelector('.sheet .win', { timeout: 15000 });
  await sendWait();
  const calm = runs((r) => r.mode === 'calm' && r.num === 1);
  check('the last life closes a record as lost, and the retry is another one that wins', calm.length === 2 && calm[0].end === 'lost' && calm[1].end === 'win' && calm[0].id !== calm[1].id, calm.map((r) => r.end).join());
  const [lost, won] = calm.length === 2 ? calm : [{ moves: [] }, { moves: [] }];
  check('the lost one: three misses, three errors', lost.moves.filter((m) => m[2] === 'm').length === 3 && lost.errors === 3 && lost.moves.every((m) => m[2] === 'm') && mono(lost.moves), JSON.stringify(lost.moves));
  check('the retry starts clean: no miss, no errors, its own cats', won.errors === 0 && won.marksAtStart === 0 && won.resumed === false && won.moves.filter((m) => m[2] === 'c').length === c1.n && !won.moves.some((m) => m[2] === 'm' || m[2] === 'z') && mono(won.moves), JSON.stringify(won.moves.map((m) => m[2]).join('')));
  const catTimes = won.moves.filter((m) => m[2] === 'c').map((m) => m[0]);
  check('calm retry: the board and a finding for every cat, waits as the cats came', won.regions === c1.regions && Array.isArray(won.why?.f) && won.why.f.length === c1.n
    && won.why.f.every((x, i) => x[0] === 'c' && x[3] === catTimes[i] - (catTimes[i - 1] ?? 0) && x[7] === i && x[5] === (i ? 0 : 1) && x[6] === 0 && x[4] <= x[3]) && !('why' in lost), JSON.stringify(won.why));
  check('calm has its clock too (no visible timer)', lost.ms > 1500 && won.ms > 2000 && won.moves.at(-1)[0] <= won.ms && won.moves[0][0] < 1500 && won.ms < 6000, `lost ${lost.ms}, won ${won.ms}, first ${won.moves[0]?.[0]}`);
  await page.evaluate(() => document.querySelectorAll('.sheet-back').forEach((n) => n.remove()));

  // ---- 6. offline: it is queued, and sent once when the phone is back ----
  await home();
  const c2 = await board('calm', 2);
  await open('#/calm/2');
  await ctx.setOffline(true);
  for (let r = 0; r < c2.n; r++) { await tapCell(page, r * c2.n + c2.solution[r]); await page.waitForTimeout(650); }
  await page.waitForSelector('.sheet .win', { timeout: 15000 });
  await sendWait();
  const stuck = await queue();
  check('offline: the record waits in the queue and nothing was sent', stuck.length === 1 && stuck[0].num === 2 && stuck[0].end === 'win' && runs((r) => r.num === 2 && r.mode === 'calm').length === 0, `${stuck.length} queued`);
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  check('back online it is sent', await until(() => runs((r) => r.num === 2 && r.mode === 'calm').length === 1));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await sleep(1500);
  check('exactly once, and the queue is empty', runs((r) => r.num === 2 && r.mode === 'calm').length === 1 && (await queue()).length === 0);
  await page.evaluate(() => document.querySelectorAll('.sheet-back').forEach((n) => n.remove()));
  check('the queue lives outside the saved game', !JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')))).includes('moves'));

  // ---- 6b. the best time anybody made, in the win sheet of a normal level (and never in calm or the daily) ----
  const SHOTS = process.env.SHOTS || `${os.homedir()}/.cache/michis-work/best-shots`;
  fs.mkdirSync(SHOTS, { recursive: true });
  const asked = [];
  page.on('request', (r) => { if (r.url().includes('/api/plays/best')) asked.push({ url: r.url(), iid: r.headers()['x-install'] }); });
  let otherSeq = 0;
  const other = async (b, num, ms, over = {}) => { // a run of another install, sent straight to the server
    const body = { v: 1, id: (0xabc000 + ++otherSeq).toString(16).padStart(16, '0'), iid: `other${otherSeq}xyz1`, mode: 'campaign', num, sig: b.sig, n: b.n, regions: b.regions, end: 'win', ms, hints: 0, errors: 0, resumed: false, marksAtStart: 0, moves: [[900, 0, 'c', 1]], ...over };
    await fetch(`${BASE}/api/plays`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  };
  const solve = async (b, { hint = false, clear = false } = {}) => {
    if (clear) { await tapCell(page, wrongCell(b, 0)); await page.waitForTimeout(400); await page.click('.tool.trash'); await page.waitForSelector('.popover'); await page.click('.popover .btn.primary'); await page.waitForTimeout(500); }
    if (hint) { await page.click('.tool.hint'); await page.waitForTimeout(500); await page.click('.tool.hint'); await page.waitForTimeout(600); }
    for (let r = 0; r < b.n; r++) {
      if ((await cats()).includes(r * b.n + b.solution[r])) continue;
      await doubleTap(page, r * b.n + b.solution[r]); await page.waitForTimeout(450);
    }
    await page.waitForSelector('.sheet .win', { timeout: 15000 });
    await page.waitForTimeout(900);
  };
  const sheetInfo = () => page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return { line: q('.sheet .best-line')?.textContent.trim() ?? null, first: !!q('.sheet .best-line.first'), fastest: !!q('.sheet .stat.fastest'), label: q('.sheet .stat.time small')?.textContent ?? null,
      aria: q('.sheet .win-stats')?.getAttribute('aria-label') ?? '', h: Math.round(q('.sheet .win').getBoundingClientRect().height), scroll: q('.sheet .win').scrollWidth <= q('.sheet .win').clientWidth + 1 };
  });
  const close = () => page.evaluate(() => document.querySelectorAll('.sheet-back').forEach((n) => n.remove()));
  await page.setViewportSize({ width: 360, height: 640 });
  // a player who got to level 30 (the levels are open up to the one after the last solved)
  await home();
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress.next = 30; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(500);
  const playLevel = async (num) => { const b = await board('campaign', num); await home(); await open(`#/play/${num}`); return b; };

  // nobody else has finished it: "the first", only in colour on the sheet, and the sheet keeps its height
  let b = await playLevel(8);
  await solve(b);
  let info = await sheetInfo();
  check('nobody else finished it: the sheet says "¡Sos el primero en pasarlo!"', info.first && info.line === '¡Sos el primero en pasarlo!' && !info.fastest && info.label === 'Tiempo', JSON.stringify(info));
  check('...and the aria label of the stats group says it too', /¡Sos el primero en pasarlo!/.test(info.aria), info.aria);
  await page.waitForTimeout(1200);
  check('...the sheet does not change after it opened', (await sheetInfo()).h === info.h && info.scroll);
  await page.screenshot({ path: `${SHOTS}/first-360x640.png` });
  await close();

  // others finished it and I am faster: the time cell in colour with its label
  b = await board('campaign', 9);
  await other(b, 9, 600000); await other(b, 9, 700000);
  await home(); await open('#/play/9');
  await solve(b);
  info = await sheetInfo();
  check('faster than the best of the others: "¡El más rápido!" on the time cell', info.fastest && info.label === '¡El más rápido!' && info.line === null && /¡El más rápido!/.test(info.aria), JSON.stringify(info));
  await page.screenshot({ path: `${SHOTS}/fastest-360x640.png` });
  await close();
  // ...and a replay of it claims nothing (it is not my first win)
  await home(); await open('#/play/9'); await solve(b);
  info = await sheetInfo();
  check('a replay claims nothing: no "first", no "fastest", no line (my own first win was already the fastest)', !info.first && !info.fastest && info.line === null && info.label !== '¡El más rápido!', JSON.stringify(info));
  await close();

  // the best of the others was quicker than me: my time as it is and a line with theirs
  b = await board('campaign', 10);
  await other(b, 10, 1500);
  await home(); await open('#/play/10'); await solve(b);
  info = await sheetInfo();
  check('slower than the best of the others: my time as today and the line "Más rápido: 0:01"', !info.fastest && !info.first && info.line === 'Más rápido: 0:01' && info.label === 'Tiempo' && /Más rápido: 0:01/.test(info.aria), JSON.stringify(info));
  await page.screenshot({ path: `${SHOTS}/line-360x640.png` });
  await close();

  // hints: no record, but the line; and "the first" still on my first win whatever hints I used
  b = await board('campaign', 11);
  await other(b, 11, 600000);
  await home(); await open('#/play/11'); await solve(b, { hint: true });
  info = await sheetInfo();
  check('a win with a hint is no record: the line, not "fastest"', !info.fastest && info.line === 'Más rápido: 10:00', JSON.stringify(info));
  await close();
  b = await board('campaign', 12);
  await home(); await open('#/play/12'); await solve(b, { hint: true });
  info = await sheetInfo();
  check('nobody else finished it and I used a hint: still "the first"', info.first, JSON.stringify(info));
  await close();
  // Borrar sends the visible clock to 0:00 but the server counts all of it: no record either
  b = await board('campaign', 13);
  await other(b, 13, 600000);
  await home(); await open('#/play/13'); await solve(b, { clear: true });
  info = await sheetInfo();
  check('a run cleared with Borrar is no record: the line, not "fastest"', !info.fastest && info.line === 'Más rápido: 10:00', JSON.stringify(info));
  await close();

  // the request: the id of the install in a header, never in the URL; one per normal level opened
  check('the request carries the id in a header and never in the URL', asked.length >= 6 && asked.every((r) => r.iid === iid && !r.url.includes(iid)), `${asked.length} requests`);
  const nAsked = asked.length;

  // offline: the sheet is as today and nothing breaks
  b = await board('campaign', 14);
  await other(b, 14, 1500);
  await home();
  await ctx.setOffline(true);
  await open('#/play/14'); await solve(b);
  info = await sheetInfo();
  check('offline: the sheet is as today (no line, no first, no fastest) and the win did not wait', !info.line && !info.first && !info.fastest && info.label === 'Tiempo', JSON.stringify(info));
  check('...and nothing was asked', asked.length === nAsked);
  await close();
  await ctx.setOffline(false);

  // calm and the daily never ask nor show it
  const c3 = await board('calm', 3);
  await home(); await open('#/calm/3');
  for (let r = 0; r < c3.n; r++) { await tapCell(page, r * c3.n + c3.solution[r]); await page.waitForTimeout(650); }
  await page.waitForSelector('.sheet .win', { timeout: 15000 });
  info = await sheetInfo();
  check('calm: the win sheet has no best time line, and none was asked', !info.line && !info.fastest && asked.length === nAsked, JSON.stringify(info));
  await close();
  await home(); await open('#/daily'); await page.waitForTimeout(1500);
  check('the daily asks nothing', asked.length === nAsked);
  await page.setViewportSize({ width: 390, height: 844 });

  const mine = lines().slice(before);
  check('anonymous: no name, token, ip or country in any stored line', !/"name"|token|"ip"|country/.test(JSON.stringify(mine)));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // ---- 7. without the force flag nothing is stored or sent under automation ----
  const quiet = await newContext(false);
  const webdriver = await quiet.page.evaluate(() => navigator.webdriver).catch(() => null);
  await quiet.page.goto(`${BASE}/#/home`); await quiet.page.waitForSelector('.home');
  const was = await quiet.page.evaluate(() => navigator.webdriver);
  const count = lines().length;
  await quiet.page.evaluate(() => { location.hash = '#/play/5'; });
  await quiet.page.waitForSelector('.board .cell'); await settled(quiet.page); await quiet.page.waitForTimeout(400);
  await tapCell(quiet.page, 0); await quiet.page.waitForTimeout(500);
  await quiet.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); location.hash = '#/home'; });
  await quiet.page.waitForSelector('.home'); await sleep(5200);
  const keys = await quiet.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('michis.plays')));
  check('without the force flag: nothing stored, nothing sent', was === true && keys.length === 0 && lines().length === count, `webdriver ${was}, keys ${keys}, lines ${lines().length - count}`);
  await quiet.ctx.close();
} finally {
  await browser.close();
  if (child) child.kill();
}
process.exit(failed ? 1 : 0);
