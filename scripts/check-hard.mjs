// Hard endless levels (T37): BASE=http://localhost:3000 NODE_PATH=/tmp/pw/node_modules node scripts/check-hard.mjs
// The chip in the title, the win-sheet line, "Nivel difícil" on home, the flame on the path, and a saved game that no longer matches its board.
import { chromium, BASE, doubleTap, tapCell, settled, quietInstall } from './lib.mjs';
import fs from 'node:fs';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };
const SHOTS = process.env.SHOTS || '/tmp/pw/shots';
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
await quietInstall(page);
await page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

// the page being left writes its own copy of the saved game back, so seed from a fresh home page and reload without leaving it
const seed = async (next, boards = {}) => {
  await page.goto(BASE + '/'); await page.waitForSelector('.home'); await page.waitForTimeout(300);
  await page.evaluate(([next, boards]) => localStorage.setItem('michis.v1', JSON.stringify({ progress: { next, best: {}, migrated: true }, boards })), [next, boards]);
};
const openLevel = async (num) => { await page.reload(); await page.waitForSelector('.home'); await page.evaluate((num) => { location.hash = '#/play/' + num; }, num); await page.waitForSelector('.board .cell'); await settled(page); };
const level = (num) => page.evaluate(async (num) => (await import(V('/js/levels.js'))).levelByNumber(num), num);
const savedBoards = () => page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).boards || {});
const marked = () => page.evaluate(() => [...document.querySelectorAll('.cell')].filter((c) => c.querySelector('.cat:not(.leaving), .st:not(.leaving)')).length);

try {
  await page.goto(BASE + '/');
  await page.waitForSelector('.home');
  await seed(70);

  // the chip: level 65 is hard, 85 very hard, 66 neither
  await openLevel(65);
  check('level 65 (every 5th) has the Difícil chip', (await page.textContent('.topbar .hard-chip')).trim() === 'Difícil');
  await page.screenshot({ path: `${SHOTS}/t37-hard-chip.png` });
  await seed(70);
  await openLevel(66);
  check('level 66 has no chip', (await page.locator('.hard-chip').count()) === 0);
  await seed(90);
  await openLevel(85);
  check('level 85 (every 25th) has the Muy difícil chip', (await page.textContent('.topbar .hard-chip')).trim() === 'Muy difícil');

  // (a level already passed ignores its saved game, so each of these seeds `next` at the level being played)
  // a saved game remembers its board; one for another board (or an old one without a signature) is dropped
  await seed(66);
  await openLevel(66);
  await doubleTap(page, 0); await page.waitForTimeout(1200);
  const b = (await savedBoards())['n:66'];
  check('a saved game carries the signature of its board', !!b && /^e\d+:[0-9a-z]+$/.test(b.sig), JSON.stringify(b && b.sig));
  await page.reload(); await page.waitForSelector('.board .cell'); await settled(page);
  check('and it is loaded again for the same board', (await marked()) >= 1);
  const lv66 = await level(66);
  const marks = '0'.repeat(lv66.n * lv66.n).split('');
  marks[lv66.solution[0]] = '2';
  await seed(66, { 'n:66': { sig: 'e0006:zzzzzz', marks: marks.join(''), ms: 5000, hints: 0 } });
  await openLevel(66);
  check('a saved game of a different board is dropped, not loaded', (await marked()) === 0 && !(await savedBoards())['n:66']);
  await seed(66, { 'n:66': { marks: marks.join(''), ms: 5000, hints: 0 } });
  await openLevel(66);
  check('an old endless save without a signature is dropped too', (await marked()) === 0);
  await seed(5, { 'n:5': { marks: '0'.repeat(25), ms: 3000, hints: 0 } });
  await openLevel(5);
  check('a campaign save without a signature is kept (the campaign did not change)', (await savedBoards())['n:5'] !== undefined);

  // the very hard win
  await seed(85);
  await openLevel(85);
  const lv = await level(85);
  for (let r = 0; r < lv.n; r++) await doubleTap(page, r * lv.n + lv.solution[r]);
  await page.waitForSelector('.sheet .win-stats', { timeout: 25000 });
  await page.waitForTimeout(900);
  check('the win sheet celebrates a very hard level', /muy difícil/.test(await page.textContent('.sheet .hard-win')), await page.textContent('.sheet .hard-win'));
  await page.screenshot({ path: `${SHOTS}/t37-very-hard-win.png` });

  // home: the next level is hard
  await seed(65);
  await page.reload(); await page.waitForSelector('.home');
  await page.waitForFunction(() => /Nivel difícil/.test(document.querySelector('.board-hint').textContent), null, { timeout: 8000 });
  check('home says Nivel difícil', true, await page.textContent('.board-hint'));
  await page.screenshot({ path: `${SHOTS}/t37-home.png` });
  await seed(66);
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(600);
  check('and nothing for an ordinary next level', !/difícil/i.test(await page.textContent('.board-hint')));
  await page.waitForSelector('.path li.hard', { timeout: 8000 });
  check('the path shows the hard level coming, the fifth of its block', (await page.locator('.path li').count()) === 5 && (await page.locator('.path li:nth-child(5).hard').count()) === 1 && (await page.locator('.path li.hard').count()) === 1);
  check('no console errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  console.log('FAIL  exception', e.message);
  await page.screenshot({ path: `${SHOTS}/t37-fail.png` }).catch(() => {});
  results.push(false);
}
await browser.close();
console.log(results.every(Boolean) ? 'all checks passed' : 'SOME CHECKS FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
