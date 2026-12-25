// The strip over the board: one tile per colour, coloured while its cat is missing. PW_DIR=... BASE=... node scripts/check-strip.mjs
import fs from 'node:fs';
import { launch, BASE, tapCell, settled } from './lib.mjs';
import { parseLevel } from '../public/js/rules.js';

const SHOTS = process.env.SHOTS || '/tmp/michis-strip';
fs.mkdirSync(SHOTS, { recursive: true });
const load = (f) => JSON.parse(fs.readFileSync(new URL(`../public/levels/${f}.json`, import.meta.url), 'utf8')).levels;
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${extra}`); };
const { browser, page, errors } = await launch();
const open = async (calm, num, theme = 'light') => {
  await page.goto(BASE + '/'); await page.waitForSelector('.home'); await page.waitForTimeout(300);
  await page.evaluate((d) => localStorage.setItem('michis.v1', JSON.stringify(d)), { progress: { next: calm ? 1 : num, best: {}, migrated: true }, calm: { next: calm ? num : 1 }, settings: { calm, theme } });
  await page.reload(); await page.waitForSelector('.home');
  await page.evaluate((h) => { location.hash = h; }, `#/${calm ? 'calm' : 'play'}/${num}`);
  await page.waitForSelector('.board .cell'); await settled(page); await page.waitForTimeout(500);
};
const strip = () => page.evaluate(() => [...document.querySelectorAll('.cat-strip > span')].map((s) => ({ c: getComputedStyle(s, '::before').backgroundColor, on: s.classList.contains('on') })));
const cellColour = (i) => page.evaluate((k) => getComputedStyle(document.querySelectorAll('.board .cell')[k]).backgroundColor, i);
for (const [calm, num, pack, idx, theme] of [[true, 16, 'calm', 15, 'light'], [false, 30, 'campaign', 29, 'light'], [false, 60, 'campaign', 59, 'dark'], [false, 61, 'endless-0', 0, 'light']]) {
  const name = `${calm ? 'calm' : 'normal'} ${num}`;
  const lv = parseLevel(load(pack)[idx]);
  await page.setViewportSize({ width: 360, height: 640 });
  await open(calm, num, theme);
  let s = await strip();
  const want = [];
  for (const g of new Set(lv.reg)) want.push(await cellColour(lv.reg.indexOf(g)));
  check(`${name}: one tile per colour, all missing, in reading order`, s.length === lv.n && s.every((x) => !x.on) && JSON.stringify(s.map((x) => x.c)) === JSON.stringify(want), JSON.stringify([s[0], want[0]]));
  const cell = lv.n + lv.solution[1];
  await tapCell(page, cell); if (!calm) await tapCell(page, cell);
  await page.waitForTimeout(700);
  s = await strip();
  const at = [...new Set(lv.reg)].indexOf(lv.reg[cell]);
  check(`${name}: only the colour of the cat placed is done`, s.every((x, i) => x.on === (i === at)));
  check(`${name}: nothing overflows`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${SHOTS}/${calm ? 'calm' : 'normal'}-${num}-${theme}.png` });
  await page.click('button[aria-label="Deshacer"]'); await page.waitForTimeout(400);
  check(`${name}: undo brings the colour back`, (await strip()).every((x) => !x.on));
}
check('no console errors', !errors.length, errors.join(' | '));
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
