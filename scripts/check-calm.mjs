// Calm mode ("Modo tranquilo"), played as a player would at 390x844 with touch.
//   PW_DIR=~/.cache/michis-pw BASE=http://localhost:3000 node scripts/check-calm.mjs
// Off by default, the switch in Settings, a first level by single taps, what a cat leaving takes with it, the shaky-hand rules, the
// hint nudge, the win sheet, reload, switching back, cats earned in calm mode, and that nothing of it ever reaches the server. Then the
// three lives: a wrong cat leaves and costs one, its cell stays crossed for good, the sheet at zero, and the normal board that never says so.
import fs from 'node:fs';
import os from 'node:os';
import { launch, BASE, cellCenter, tapCell, settled, doubleTap } from './lib.mjs';
import { parseLevel, relatedCells } from '../public/js/rules.js';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const SHOTS = process.env.SHOTS || `${os.homedir()}/.cache/michis-work/calm-shots`;
fs.mkdirSync(SHOTS, { recursive: true });

const pack = JSON.parse(fs.readFileSync(new URL('../public/levels/calm.json', import.meta.url), 'utf8')).levels;
const solutionCells = (lv) => { const p = parseLevel(lv); return p.solution.map((c, r) => r * p.n + c); };
const related = (lv, i) => { const p = parseLevel(lv); return relatedCells(p.n, p.reg, i); };
const same = (a, b) => JSON.stringify([...a].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));

const { browser, context, page, errors } = await launch();
const patches = []; // what the game tells the server about me
await context.route('**/api/players/me', async (route) => {
  if (route.request().method() === 'PATCH') patches.push(JSON.parse(route.request().postData() || '{}'));
  await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});

// the fake player's other calls (the friends nudge of the normal home) get an empty answer instead of a 401
await context.route('**/api/friends**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ me: { levelsDone: 6 }, friends: [] }) }));

const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')));
// the page being left writes its own copy of a saved game back: seed from a fresh home and reload without leaving it
const seed = async (data) => {
  await page.goto(BASE + '/'); await page.waitForSelector('.home'); await page.waitForTimeout(300);
  await page.evaluate((d) => localStorage.setItem('michis.v1', JSON.stringify(d)), data);
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(400);
};
const PLAYER = { id: 'p-1', name: 'Abu', token: 'tok-1' };
const calmSeed = (next, extra = {}) => ({ progress: { next: 1, best: {}, migrated: true }, calm: { next }, settings: { calm: true }, ...extra });
const open = async (num) => { await page.evaluate((h) => { location.hash = h; }, `#/calm/${num}`); await page.waitForSelector('.board .cell'); await settled(page); await page.waitForTimeout(350); };
const snap = () => page.evaluate(() => {
  const o = { cat: [], auto: [], stitch: [] };
  document.querySelectorAll('.board .cell').forEach((c, i) => {
    if (c.querySelector('.cat:not(.leaving)')) o.cat.push(i);
    const st = c.querySelector('.st:not(.leaving)');
    if (st) (st.classList.contains('auto') ? o.auto : o.stitch).push(i);
  });
  return o;
});
const sameSnap = (a, b) => same(a.cat, b.cat) && same(a.auto, b.auto) && same(a.stitch, b.stitch);
const wait = (ms = 600) => page.waitForTimeout(ms); // separate taps on one cell stay outside the 500 ms of a shaky hand
const pitch = async () => { const a = await cellCenter(page, 0); const b = await cellCenter(page, 1); return b.x - a.x; };
const drag = async (from, to, steps = 8) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up(); };
const openSettings = async () => { await page.click('.home .gear'); await page.waitForSelector('.sheet'); await page.waitForTimeout(350); };
const row = (name) => page.locator('.sheet .toggle', { hasText: name });
const closeSheet = async () => { await page.mouse.click(195, 12); await page.waitForTimeout(450); };
const tip = async () => (await page.locator('.calm-tip').count()) ? (await page.textContent('.calm-tip')).trim() : null;

try {
  // ---- 1. off by default: home as it always was ----
  await seed({ progress: { next: 7, best: {}, migrated: true }, player: PLAYER });
  check('off by default: no calm class on the page', !(await page.evaluate(() => document.documentElement.classList.contains('calm'))));
  check('home is the normal one: level 7, daily and friends tiles', (await page.textContent('.home-actions .btn.primary')).includes('Jugar nivel 7') && (await page.locator('.tiles .btn').count()) === 2);
  await openSettings();
  check('settings: the calm switch comes first and the two rows are there', (await page.locator('.sheet .group').first().textContent()).includes('Modo tranquilo') && (await row('Cruces automáticas').isVisible()) && (await row('Mostrar tiempo').isVisible()));
  check('its note explains it', (await page.textContent('.sheet .group')).includes('Niveles más fáciles, que avanzan de a poco'));

  // ---- 2. turn it on: home changes behind the open sheet ----
  await row('Modo tranquilo').locator('.switch').tap();
  await page.waitForTimeout(500);
  check('the sheet is still open and working', (await page.locator('.sheet').count()) === 1 && (await page.locator('.sheet .toggle').count()) >= 5);
  check('home behind it is the calm one: no tiles, level 1, no crown chip', (await page.locator('.home .tiles').count()) === 0 && (await page.textContent('.home-actions .btn.primary')).includes('Jugar nivel 1') && (await page.locator('.home .crown-chip').count()) === 0);
  check('the text class is on', await page.evaluate(() => document.documentElement.classList.contains('calm')));
  check('the two rows hide, live', !(await row('Cruces automáticas').isVisible()) && !(await row('Mostrar tiempo').isVisible()));
  check('the other rows stay', (await row('Sonido').isVisible()) && (await row('Vibración').isVisible()));
  await closeSheet();
  check('closing the sheet leaves calm home on screen', (await page.locator('.sheet').count()) === 0 && (await page.locator('.home').count()) === 1);
  await page.screenshot({ path: `${SHOTS}/home.png` });

  // ---- 3. level 1 by single taps ----
  await page.click('.home-actions .btn.primary');
  await page.waitForSelector('.board .cell'); await settled(page); await wait(400);
  check('it opens #/calm/1 with its tip and no clock', (await page.evaluate(() => location.hash)) === '#/calm/1' && (await tip()) === 'Tocá una casilla para poner un michi. Va uno en cada color.' && (await page.locator('.timer').count()) === 0);
  check('the title says Nivel 1', (await page.textContent('.topbar h2')).includes('Nivel 1'));
  await page.screenshot({ path: `${SHOTS}/level1.png` });
  const L1 = pack[0];
  const [A, E, B, D] = solutionCells(L1); // rows 0..3
  const rel = (i) => related(L1, i);

  await tapCell(page, A); await wait(400);
  let s = await snap();
  check('one tap puts a cat and the game draws its crosses', same(s.cat, [A]) && same(s.auto, rel(A)), JSON.stringify(s));
  await wait(); await tapCell(page, B); await wait(400);
  s = await snap();
  check('a second cat adds its own', same(s.cat, [A, B]) && same(s.auto, [...new Set([...rel(A), ...rel(B)])].filter((k) => k !== A && k !== B)));
  await wait(); await tapCell(page, A); await wait(400);
  s = await snap();
  check('tapping a cat again takes it away with the crosses only it explained, nothing else', same(s.cat, [B]) && same(s.auto, rel(B)) && s.stitch.length === 0, JSON.stringify(s));

  // a quick second tap on the same cell is a shaky hand
  await wait(); await tapCell(page, A); await tapCell(page, A); await wait(400);
  s = await snap();
  check('a quick second tap on the same cell is ignored (the cat stays)', same(s.cat, [A, B]), JSON.stringify(s.cat));
  await wait(); await page.click('button[aria-label="Deshacer"]'); await wait(400);
  s = await snap();
  check('undo restores exactly one step: the cat and its crosses go together', same(s.cat, [B]) && same(s.auto, rel(B)), JSON.stringify(s));

  // an automatic cross explains itself and changes nothing
  const before = await snap();
  const undoOff = await page.locator('button[aria-label="Deshacer"]').isDisabled();
  await tapCell(page, before.auto[0]);
  let flashed = true;
  await page.waitForSelector('.cell .clash', { timeout: 800 }).catch(() => { flashed = false; });
  await wait(900);
  const after = await snap();
  check('tapping an automatic cross changes nothing', sameSnap(before, after) && undoOff === (await page.locator('button[aria-label="Deshacer"]').isDisabled()));
  check('...and flashes the cells that explain it', flashed);

  // a finger that slips into the next cell is still a tap on the one it went down on
  const p = await pitch();
  const dc = await cellCenter(page, D);
  await page.mouse.move(dc.x, dc.y); await page.mouse.down(); await page.mouse.move(dc.x + p * 0.7, dc.y, { steps: 4 }); await page.mouse.up();
  await wait(400);
  s = await snap();
  check('a small slip of the finger still counts as a tap on the start cell', same(s.cat, [B, D]) && s.stitch.length === 0, JSON.stringify(s));

  // the hint button calls for attention when a colour has no room left (a wrong cat is a miss now: the crosses come from a drag)
  check('no nudge while there is room', (await page.locator('.tool.hint.nudge-hint').count()) === 0);
  const single = [...new Set(parseLevel(L1).reg)].map((g) => [...parseLevel(L1).reg].flatMap((v, i) => (v === g ? [i] : []))).find((c) => c.length === 1 && !s.cat.includes(c[0]) && !s.auto.includes(c[0]));
  const sc0 = await cellCenter(page, single[0]);
  const toward = single[0] % 4 < 3 ? p : -p;
  await wait(); await drag(sc0, { x: sc0.x + toward * 1.2, y: sc0.y }); await wait(400);
  check('hint gets nudge-hint at once when a colour is left without room', (await page.locator('.tool.hint.nudge-hint').count()) === 1, `cross on cell ${single[0]} (colour ${parseLevel(L1).reg[single[0]]})`);
  await page.click('.tool.hint'); await page.waitForSelector('.hint-bubble');
  check('pressing the hint takes the nudge away', (await page.locator('.tool.hint.nudge-hint').count()) === 0);
  await page.click('.hint-bubble .x'); await wait(300);
  await page.click('button[aria-label="Deshacer"]'); await wait(400);
  check('and a change keeps it away', (await page.locator('.tool.hint.nudge-hint').count()) === 0 && same((await snap()).cat, [B, D]));

  // reload keeps the board
  await wait(700);
  const kept = await snap();
  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page); await wait(400);
  check('reload keeps the board', sameSnap(kept, await snap()) && (await page.evaluate(() => location.hash)) === '#/calm/1');

  // ---- 4. the win ----
  await tapCell(page, E); await wait(400);
  await tapCell(page, A);
  await page.waitForSelector('.sheet .win', { timeout: 20000 });
  await wait(1000);
  check('win sheet says ¡Muy bien! with no crown', (await page.textContent('.sheet .win h2')).trim() === '¡Muy bien!' && (await page.locator('.sheet .crown-big, .sheet .crown-line').count()) === 0);
  check('no stats row and no challenge button', (await page.locator('.sheet .win-stats').count()) === 0 && !(await page.textContent('.sheet')).includes('Retar a un amigo'));
  check('level counter, next michi bar and the buttons are there', (await page.locator('.sheet .lvl-count').count()) === 1 && (await page.locator('.sheet .next-bar, .sheet .unlock').count()) === 1 && (await page.textContent('.sheet .actions')).includes('Siguiente nivel') && (await page.textContent('.sheet .actions')).includes('Volver'));
  await page.screenshot({ path: `${SHOTS}/win.png` });
  let st = await store();
  check('only the calm cursor moved', st.calm.next === 2 && st.progress.next === 7, JSON.stringify([st.calm, st.progress.next]));
  check('no crown or time was stored for it', !st.progress.best['1']);
  await page.click('.sheet .actions .btn.primary');
  await page.waitForSelector('.calm-tip'); await settled(page);
  check('next level goes to #/calm/2 with its own tip', (await page.evaluate(() => location.hash)) === '#/calm/2' && (await tip()) === 'En cada fila y en cada columna también va uno solo.');
  // a level ahead of the cursor is not reachable
  await page.evaluate(() => { location.hash = '#/calm/9'; }); await page.waitForFunction(() => location.hash === '#/home'); await page.waitForSelector('.home');
  check('a level ahead of the cursor sends you home', true);

  // ---- 5. switching it off brings the normal game back ----
  await settled(page);
  check('home in calm mode says level 2 and 4x4', (await page.textContent('.home-actions .btn.primary')).includes('Jugar nivel 2') && /4×4/.test(await page.textContent('.board-hint')));
  await openSettings();
  await row('Modo tranquilo').locator('.switch').tap(); await page.waitForTimeout(500);
  check('off again: the normal home with level 7 and its tiles, the sheet still open', (await page.locator('.sheet').count()) === 1 && (await page.textContent('.home-actions .btn.primary')).includes('Jugar nivel 7') && (await page.locator('.home .tiles .btn').count()) === 2);
  check('the two rows are back and the page class is gone', (await row('Cruces automáticas').isVisible()) && (await row('Mostrar tiempo').isVisible()) && !(await page.evaluate(() => document.documentElement.classList.contains('calm'))));
  await closeSheet();
  st = await store();
  check('progress.next is untouched and the calm cursor is kept', st.progress.next === 7 && st.calm.next === 2);

  // ---- 6. nothing of calm mode reaches the server ----
  await wait(2200);
  check('every update to the server carried the normal levelsDone (6)', patches.length >= 1 && patches.every((b) => b.levelsDone === 6 && !JSON.stringify(b).includes('calm')), JSON.stringify(patches.map((b) => b.levelsDone)));

  // ---- 7. the cat of level 4 wakes in calm mode and stays awake in the normal one ----
  await seed(calmSeed(4));
  await open(4);
  for (const c of solutionCells(pack[3])) { await tapCell(page, c); await wait(300); }
  await page.waitForSelector('.sheet .win', { timeout: 20000 });
  await wait(900);
  check('level 4 solved wakes a new cat', (await page.locator('.sheet .unlock').count()) === 1 && /Michi nuevo/.test(await page.textContent('.sheet .unlock')));
  await page.click('.sheet .actions .side .btn'); await page.waitForSelector('.home'); await settled(page);
  await openSettings(); await row('Modo tranquilo').locator('.switch').tap(); await page.waitForTimeout(400); await closeSheet();
  await page.evaluate(() => { location.hash = '#/collection'; }); await page.waitForSelector('.skin-grid'); await settled(page);
  const cards = await page.locator('.skin').count();
  check('in normal mode the cat of threshold 4 is still awake', (await page.locator('.skin.locked').count()) === cards - 2, `${cards - (await page.locator('.skin.locked').count())} awake`);
  check('and its "Faltan" counts are sensible', (await page.locator('.skin.locked .sub').allTextContents()).every((t) => /^Falta(n \d+| 1)$/.test(t.trim())));

  // ---- 8. the hint button also calls after a while without a move ----
  await seed(calmSeed(3));
  await open(3);
  await wait(4000);
  check('no nudge after a few seconds', (await page.locator('.tool.hint.nudge-hint').count()) === 0);
  await wait(23000);
  check('nudge after 25 s without a change', (await page.locator('.tool.hint.nudge-hint').count()) === 1);
  check('no hint by itself yet at 27 s', (await page.locator('.hint-bubble').count()) === 0);
  await wait(19000); // 46 s without a change
  check('the hint comes up by itself after 45 s without a change', (await page.locator('.hint-bubble').count()) === 1);
  const hinted = await store();
  check('...and it is not counted among the hints the person asked for', (hinted.boards['t:3']?.hints || 0) === 0, JSON.stringify(hinted.boards['t:3']));
  await page.click('.hint-bubble .x'); await wait(5000);
  check('...closing it starts the wait over: it does not come back at once', (await page.locator('.hint-bubble').count()) === 0);
  await tapCell(page, solutionCells(pack[2])[0]); await wait(400);
  check('...and a change on the board takes the nudge away', (await page.locator('.tool.hint.nudge-hint').count()) === 0);

  // ---- 9. a 6x6 board: drags paint and erase crosses only, and never touch the automatic ones ----
  const i6 = pack.findIndex((l) => l.n === 6) + 4;
  const L6 = pack[i6];
  await seed(calmSeed(i6 + 1));
  await open(i6 + 1);
  const s0 = solutionCells(L6)[0];
  await tapCell(page, s0); await wait(500);
  const base = await snap();
  const free = (k) => !base.cat.includes(k) && !base.auto.includes(k);
  let e = -1;
  for (let r = 5; r >= 3 && e < 0; r--) for (let c = 0; c < 5 && e < 0; c++) if (free(r * 6 + c) && free(r * 6 + c + 1)) e = r * 6 + c;
  check('6x6 test cells found', e >= 0, `e=${e}`);
  const p6 = await pitch();
  const ec = await cellCenter(page, e);
  await drag(ec, { x: ec.x + p6 * 1.2, y: ec.y });
  await wait(300);
  s = await snap();
  check('a drag from an empty cell paints crosses', same(s.stitch, [e, e + 1]) && same(s.auto, base.auto) && same(s.cat, base.cat), JSON.stringify(s));
  const top = await cellCenter(page, e % 6);
  await drag(ec, { x: ec.x, y: top.y });
  await wait(300);
  s = await snap();
  check('a drag from a cross erases crosses only, never the automatic ones', same(s.stitch, [e + 1]) && same(s.auto, base.auto) && same(s.cat, base.cat), JSON.stringify(s));
  const autoCell = base.auto.find((k) => k < 6 && k !== s0);
  const ac = await cellCenter(page, autoCell);
  const far = await cellCenter(page, autoCell < 3 ? 5 : 0);
  await drag(ac, { x: far.x, y: ac.y });
  await wait(300);
  const afterAuto = await snap();
  check('a drag from an automatic cross does nothing', same(afterAuto.stitch, [e + 1]) && same(afterAuto.auto, base.auto) && same(afterAuto.cat, base.cat), JSON.stringify(afterAuto));
  const sc = await cellCenter(page, s0);
  await drag(sc, { x: sc.x, y: sc.y + p6 * 3 });
  await wait(300);
  check('a drag from a cat does nothing', sameSnap(afterAuto, await snap()));
  await page.screenshot({ path: `${SHOTS}/level6x6.png` });

  // ---- 10. an 8x8 board with a hint open: the bubble and its buttons are big ----
  const i8 = pack.findIndex((l) => l.n === 8) + 3;
  await seed(calmSeed(i8 + 1));
  await open(i8 + 1);
  await page.click('.tool.hint'); await page.waitForSelector('.hint-bubble'); await wait(500);
  const bub = await page.evaluate(() => {
    const px = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
    const box = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { text: px('.hint-bubble p'), go: px('.hint-bubble .go'), x: box('.hint-bubble .x'), tool: px('.tool'), board: box('.board'), bar: box('.toolbar'), vh: innerHeight, scrollW: document.documentElement.scrollWidth, w: innerWidth };
  });
  check('hint bubble text is 19px or more, the close button 44px', bub.text >= 19 && bub.go >= 19 && bub.x.width >= 44 && bub.x.height >= 44, JSON.stringify([bub.text, bub.go, bub.x.width]));
  check('8x8 fits the phone: board above the toolbar, no sideways scroll', bub.board.bottom <= bub.bar.top + 1 && bub.bar.bottom <= bub.vh && bub.scrollW <= bub.w, JSON.stringify([bub.board.bottom, bub.bar.top, bub.bar.bottom]));
  await page.screenshot({ path: `${SHOTS}/level8x8-hint.png` });

  // ---- 11. a small phone: 360x640 ----
  await page.setViewportSize({ width: 360, height: 640 });
  await seed(calmSeed(40));
  const homeBox = await page.evaluate(() => ({ btn: document.querySelector('.home-actions .btn.primary').getBoundingClientRect().bottom, vh: innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth }));
  check('360x640 home: the play button is on screen', homeBox.btn <= homeBox.vh && homeBox.sw <= homeBox.w, JSON.stringify(homeBox));
  await page.screenshot({ path: `${SHOTS}/home-360x640.png` });
  await seed(calmSeed(1));
  await open(1);
  const small = await page.evaluate(() => ({ board: document.querySelector('.board').getBoundingClientRect(), bar: document.querySelector('.toolbar').getBoundingClientRect(), tip: document.querySelector('.calm-tip').getBoundingClientRect(), vh: innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth, tipPx: parseFloat(getComputedStyle(document.querySelector('.calm-tip')).fontSize) }));
  check('360x640 level 1: tip, board and toolbar all fit', small.tip.bottom <= small.board.top + 20 && small.board.bottom <= small.bar.top + 1 && small.bar.bottom <= small.vh && small.sw <= small.w && small.tipPx >= 20, JSON.stringify([small.tip.bottom, small.board.top, small.board.bottom, small.bar.top, small.bar.bottom]));
  await page.screenshot({ path: `${SHOTS}/level1-360x640.png` });

  // ---- 12. three lives (360x640) ----
  await seed(calmSeed(1));
  await open(1);
  const wrongOf = (lv) => { const q = parseLevel(lv); return Array.from({ length: q.n * q.n }, (_, i) => i).filter((i) => q.solution[(i / q.n) | 0] !== i % q.n); };
  const W = wrongOf(L1); // cells of level 1 that are not in its solution
  const W1 = W[0];
  const W2 = W[5];
  const W3 = W[10];
  const heartsInfo = () => page.evaluate(() => {
    const el = document.querySelector('.topbar .lives');
    const hs = [...document.querySelectorAll('.topbar .lives .life')];
    const r = hs.map((x) => x.getBoundingClientRect());
    const mid = document.querySelector('.topbar .mid h2').getBoundingClientRect();
    return { n: hs.length, lost: hs.filter((x) => x.classList.contains('lost')).length, label: el && el.getAttribute('aria-label'), role: el && el.getAttribute('role'), min: Math.min(...r.map((b) => Math.min(b.width, b.height))), midOff: Math.abs((mid.left + mid.right) / 2 - innerWidth / 2), overlap: mid.right > r[0].left || mid.left < document.querySelector('.topbar .icon-btn').getBoundingClientRect().right, sw: document.documentElement.scrollWidth, w: innerWidth, opLost: hs.map((x) => +getComputedStyle(x).opacity) };
  });
  const cellState = (i) => page.evaluate((i) => {
    const c = document.querySelectorAll('.board .cell')[i];
    const st = c.querySelector('.st:not(.leaving)');
    return { cat: !!c.querySelector('.cat:not(.leaving)'), expr: c.querySelector('.cat') && c.querySelector('.cat').dataset.expr, cross: !!st, hidden: !!st && getComputedStyle(st).visibility === 'hidden', clash: !!c.querySelector('.clash') };
  }, i);
  const lives = async () => (await heartsInfo()).lost;
  const saved = async () => (await store()).boards['t:1'];
  const missAt = async (i) => { await tapCell(page, i); await wait(250); };

  let hi = await heartsInfo();
  check('lives: three hearts, none lost, a role and a label, 22px or more each', hi.n === 3 && hi.lost === 0 && hi.role === 'img' && hi.label === 'Te quedan 3 vidas' && hi.min >= 22, JSON.stringify(hi));
  check('lives: the title stays centred, nothing overlaps or overflows at 360px', hi.midOff <= 2 && !hi.overlap && hi.sw <= hi.w, JSON.stringify([hi.midOff, hi.overlap, hi.sw]));
  await tapCell(page, W1); await wait(300);
  let cs = await cellState(W1);
  check('a wrong cat shows worried on its cell, over a hidden cross, with the red flash', cs.cat && cs.expr === 'worried' && cs.cross && cs.hidden && cs.clash, JSON.stringify(cs));
  hi = await heartsInfo();
  check('...and one heart is gone at once', hi.lost === 1 && hi.label === 'Te quedan 2 vidas' && hi.opLost[0] === 1 && hi.opLost[2] < 0.5, JSON.stringify(hi));
  await page.screenshot({ path: `${SHOTS}/lives-miss-360x640.png` });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await wait(250);
  await page.screenshot({ path: `${SHOTS}/lives-miss-dark-360x640.png` });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await wait(900);
  cs = await cellState(W1);
  check('the cat leaves by itself and the cell keeps its cross', !cs.cat && cs.cross && !cs.hidden, JSON.stringify(cs));
  let sv = await saved();
  check('no step to undo and the cell is saved as a cross with the miss', (await page.locator('button[aria-label="Deshacer"]').isDisabled()) && sv.marks[W1] === '1' && JSON.stringify(sv.missed) === JSON.stringify([W1]), JSON.stringify(sv));
  await wait(); await tapCell(page, W1); await wait(300);
  cs = await cellState(W1);
  check('tapping the missed cell again costs nothing and changes nothing (it only flashes)', (await lives()) === 1 && !cs.cat && cs.cross && cs.clash && JSON.stringify((await saved()).missed) === JSON.stringify([W1]));
  await wait(900);

  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page); await wait(400);
  cs = await cellState(W1);
  check('reload keeps the hearts and the cross', (await lives()) === 1 && !cs.cat && cs.cross && !cs.hidden);

  // a cross drawn by hand is not a missed cell: tapping it tries a cat and can cost a life
  const w2c = await cellCenter(page, W2);
  const toward2 = W2 % 4 < 3 ? p * 1.2 : -p * 1.2;
  await drag(w2c, { x: w2c.x + toward2, y: w2c.y }); await wait(500);
  check('a drag draws the hand crosses (and costs nothing)', (await snap()).stitch.includes(W2) && (await lives()) === 1);
  await tapCell(page, W2); await wait(300);
  cs = await cellState(W2);
  check('a cross drawn by hand still tries a cat: it is a miss', cs.cat && cs.expr === 'worried' && (await lives()) === 2 && JSON.stringify((await saved()).missed.sort()) === JSON.stringify([W1, W2].sort()));
  await wait(900);
  // undo never brings back a missed cell or its life
  const [Ar] = solutionCells(L1);
  await wait(); await tapCell(page, Ar); await wait(400);
  await page.click('button[aria-label="Deshacer"]'); await wait(300);
  await page.click('button[aria-label="Deshacer"]').catch(() => {}); await wait(300);
  s = await snap();
  check('undo never clears a missed cell or gives a life back', s.stitch.includes(W1) && s.stitch.includes(W2) && (await lives()) === 2 && s.cat.length === 0, JSON.stringify(s));
  // an erasing drag skips a missed cell
  const w1c = await cellCenter(page, W1);
  const toward1 = W1 % 4 < 3 ? p * 1.2 : -p * 1.2;
  await drag(w1c, { x: w1c.x + toward1, y: w1c.y }); await wait(400);
  check('a drag over a missed cell does not erase it', (await snap()).stitch.includes(W1) && (await lives()) === 2);

  // Borrar is the same restart: the lives come back and there is nothing to undo
  await page.click('.tool.trash'); await page.waitForSelector('.popover'); await page.click('.popover .btn.primary'); await wait(500);
  hi = await heartsInfo(); s = await snap();
  check('Borrar gives the three lives back and an empty board with nothing to undo', hi.lost === 0 && s.cat.length + s.auto.length + s.stitch.length === 0 && (await page.locator('button[aria-label="Deshacer"]').isDisabled()) && (await page.locator('.tool.trash').isDisabled()));
  check('...and the save says so', JSON.stringify((await saved()).missed) === '[]' && /^0+$/.test((await saved()).marks));

  // the third miss: the sheet
  await missAt(W1); await wait(); await missAt(W2); await wait(); await missAt(W3);
  hi = await heartsInfo();
  check('three misses leave no hearts and the label says so', hi.lost === 3 && hi.label === 'No te quedan vidas', JSON.stringify(hi));
  check('the board is locked and the toolbar disabled at once', (await page.locator('.tool:disabled').count()) === 3 && !(await page.locator('.sheet').count()));
  await wait(700); // the last wrong cat has left
  await tapCell(page, Ar); await wait(300);
  check('a tap on the locked board does nothing', (await snap()).cat.length === 0);
  await page.waitForSelector('.sheet .lost', { timeout: 3000 });
  await wait(500);
  check('the sheet is kind and offers two ways out', (await page.textContent('.sheet h2')) === 'Se terminaron las vidas' && (await page.textContent('.sheet p')) === 'No pasa nada. Empezá este nivel otra vez, con tres vidas.' && (await page.locator('.sheet .btn').allTextContents()).join('|') === 'Probar de nuevo|Volver');
  await page.mouse.click(195, 100); await wait(400);
  check('it cannot be dismissed by a tap outside', (await page.locator('.sheet .lost').count()) === 1);
  await page.screenshot({ path: `${SHOTS}/lives-zero-360x640.png` });
  await page.click('.sheet .btn.primary'); await wait(600);
  hi = await heartsInfo(); s = await snap();
  check('"Probar de nuevo": same level, empty board, three hearts, no sheet, no hint after the first loss', (await page.locator('.sheet').count()) === 0 && (await page.locator('.hint-bubble').count()) === 0 && hi.lost === 0 && s.cat.length + s.auto.length + s.stitch.length === 0 && (await page.evaluate(() => location.hash)) === '#/calm/1');
  check('...unlocked with the toolbar right (nothing to undo or clear, hint ready)', (await page.locator('button[aria-label="Deshacer"]').isDisabled()) && (await page.locator('.tool.trash').isDisabled()) && !(await page.locator('.tool.hint').isDisabled()));
  await tapCell(page, Ar); await wait(400);
  check('...and a right cat can be put again', (await snap()).cat.includes(Ar) && (await lives()) === 0);
  sv = await saved();
  check('...the save has no misses', JSON.stringify(sv.missed) === '[]' && sv.marks[Ar] === '2');
  // the second loss in a row opens the next try with the hint up (owner 2026-12-27), asked by nobody: three hearts, an empty board, not counted
  await page.setViewportSize({ width: 360, height: 640 }); await wait();
  await page.click('.tool.trash'); await page.waitForSelector('.popover'); await page.click('.popover .btn.primary'); await wait(400);
  await missAt(W1); await wait(); await missAt(W2); await wait(); await missAt(W3);
  await page.waitForSelector('.sheet .lost', { timeout: 3000 }); await wait(500);
  await page.click('.sheet .btn.primary'); await wait(800);
  hi = await heartsInfo(); s = await snap();
  check('a second loss in a row opens the next try with the hint up, three hearts and an empty board', (await page.locator('.hint-bubble').count()) === 1 && hi.lost === 0 && s.cat.length + s.auto.length + s.stitch.length === 0 && (await page.locator('.sheet').count()) === 0);
  check('...and it is not counted among the hints the person asked for', (await saved()).hints === 0);
  await page.screenshot({ path: `${SHOTS}/hint-after-two-losses-360x640.png` });
  await page.setViewportSize({ width: 390, height: 844 }); await wait();
  await page.click('.hint-bubble .x'); await wait(300);
  await tapCell(page, Ar); await wait(400);

  // leaving at zero lives and coming back: a fresh board
  await wait(); await page.click('.tool.trash'); await page.waitForSelector('.popover'); await page.click('.popover .btn.primary'); await wait(400);
  await missAt(W1); await wait(); await missAt(W2); await wait(); await missAt(W3);
  await page.waitForSelector('.sheet .lost', { timeout: 3000 }); await wait(500);
  await page.click('.sheet .btn.ghost'); await page.waitForSelector('.home'); await settled(page);
  await open(1);
  hi = await heartsInfo(); s = await snap();
  check('going back at zero lives and reopening gives a fresh board with three hearts', hi.lost === 0 && s.cat.length + s.auto.length + s.stitch.length === 0 && (await page.locator('.sheet').count()) === 0, JSON.stringify([hi.lost, s]));
  // reloading at zero lives: the same
  await missAt(W1); await wait(); await missAt(W2); await wait(); await missAt(W3);
  await page.waitForSelector('.sheet .lost', { timeout: 3000 }); await wait(500);
  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page); await wait(500);
  hi = await heartsInfo(); s = await snap();
  check('reloading at zero lives gives a fresh board too', hi.lost === 0 && s.cat.length + s.auto.length + s.stitch.length === 0 && (await page.locator('.sheet').count()) === 0);

  // the tip of level 6
  await seed(calmSeed(6)); await open(6);
  check('level 6 tells about the lives', (await tip()) === 'Si un michi no va ahí, se va solo y perdés una vida.');

  // an old save with a wrong cat opens without it, without charging a life
  await page.goto(BASE + '/'); await page.waitForSelector('.home'); await wait(300);
  const wrongCat = W[3];
  const goodOld = solutionCells(L1).find((c) => c !== wrongCat && !related(L1, wrongCat).includes(c) && c !== wrongCat);
  const merged = new Array(16).fill(0);
  for (const c of [goodOld, wrongCat]) { merged[c] = 2; for (const k of related(L1, c)) if (merged[k] === 0) merged[k] = 3; }
  await page.evaluate((d) => localStorage.setItem('michis.v1', JSON.stringify(d)), calmSeed(1, { boards: { 't:1': { marks: merged.join(''), ms: 0, hints: 0, errors: 1 } } }));
  await page.reload(); await page.waitForSelector('.home'); await wait(400);
  await open(1);
  s = await snap(); hi = await heartsInfo();
  check('an old save with a wrong cat opens without it and with three lives', !s.cat.includes(wrongCat) && s.cat.includes(goodOld) && hi.lost === 0, JSON.stringify([s, wrongCat, goodOld]));

  // a long title keeps the bar in order
  await seed(calmSeed(1234)); await open(1234);
  hi = await heartsInfo();
  check('"Nivel 1234" fits at 360px with the hearts and stays centred', (await page.textContent('.topbar h2')).includes('Nivel 1234') && hi.midOff <= 2 && !hi.overlap && hi.sw <= hi.w, JSON.stringify([hi.midOff, hi.overlap, hi.sw]));

  // ---- 13. the normal board is as it was: no hearts, and a wrong cat stays ----
  await seed({ progress: { next: 1, best: {}, migrated: true }, player: PLAYER });
  await page.evaluate(() => { location.hash = '#/play/1'; }); await page.waitForSelector('.board .cell'); await settled(page); await wait(400);
  check('normal mode shows no hearts and no calm bar', (await page.locator('.lives').count()) === 0 && (await page.locator('.topbar.has-lives').count()) === 0 && (await page.locator('.timer').count()) === 1);
  await doubleTap(page, 0); await wait(1800); // level 1 (c001) has its cat of row 0 in column 3, so cell 0 is wrong
  check('a wrong cat stays on its normal board and is only marked as a clash if it breaks a rule', (await page.locator('.board .cell:first-child .cat').count()) === 1);
  await wait(46000);
  check('the normal game never brings up a hint by itself, not after 45 s either', (await page.locator('.hint-bubble').count()) === 0 && (await page.locator('.tool.hint.nudge-hint').count()) === 0);

  check('no console errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.log('FAIL  exception', e.message);
  await page.screenshot({ path: `${SHOTS}/fail.png` }).catch(() => {});
  results.push(false);
}
await browser.close();
console.log(results.every(Boolean) ? 'all checks passed' : 'SOME CHECKS FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
